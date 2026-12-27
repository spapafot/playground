import { EMPTY_VALUE } from '../../../config';
import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import {
  type ReplicaRegionDraft,
  toReplicaRegionInputs,
  validateReplicaRows,
} from '../components/ReplicaRegionsEditor';
import { hasUnsavedPolicy, type PolicyEdit } from '../policy-edit';
import { regionName } from '../replica-regions';
import {
  adminSecretOf,
  defaultRotationDraft,
  hasRotationErrors,
  type RotationDraft,
  toRotationInput,
  validateRotationDraft,
} from '../rotation-form';
import {
  emptySecretValueDraft,
  type SecretValueDraft,
  secretStringFromDraft,
  validateSecretValueDraft,
} from '../secret-value';
import type { CreateSecretInput, Database, RotationInput } from '../secretsmanager-types';

export type SecretType = 'rds' | 'docdb' | 'redshift' | 'other-database' | 'other';
export type OtherDatabaseEngine = 'mariadb' | 'mysql' | 'postgres' | 'oracle' | 'sqlserver';

export const STEP_INDEX = { secretType: 0, configure: 1, rotation: 2, review: 3 } as const;
export const STEP_TITLES = [
  'Choose secret type',
  'Configure secret',
  'Configure rotation',
  'Review',
] as const;
const LAST_STEP_INDEX = STEP_INDEX.review;

interface SecretTypeOption {
  value: SecretType;
  label: string;
  description?: string;
}

// The console's tiles in captured order; "Managed external secret" is left out (see the spec)
export const SECRET_TYPE_OPTIONS: readonly SecretTypeOption[] = [
  { value: 'rds', label: 'Credentials for Amazon RDS database' },
  { value: 'docdb', label: 'Credentials for Amazon DocumentDB database' },
  { value: 'redshift', label: 'Credentials for Amazon Redshift data warehouse' },
  { value: 'other-database', label: 'Credentials for other database' },
  { value: 'other', label: 'Other type of secret', description: 'API key, OAuth token, other.' },
];

export const OTHER_DATABASE_ENGINES: ReadonlyArray<{ value: OtherDatabaseEngine; label: string }> =
  [
    { value: 'mariadb', label: 'MariaDB' },
    { value: 'mysql', label: 'MySQL' },
    { value: 'postgres', label: 'PostgreSQL' },
    { value: 'oracle', label: 'Oracle Database' },
    { value: 'sqlserver', label: 'SQL Server' },
  ];

export const MAX_NAME_LENGTH = 512;
export const MAX_DESCRIPTION_LENGTH = 250;
const NAME_PATTERN = /^[A-Za-z0-9/_+=.@-]+$/;
export const NAME_CONSTRAINT =
  'Secret name must contain only alphanumeric characters and the characters /_+=.@-';
const MIN_PORT = 1;
const MAX_PORT = 65535;
const WHOLE_NUMBER = /^\d+$/;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const RESERVED_TAG_PREFIX = 'aws:';
// The engine a DocumentDB secret names, from the AWS doc on the secret JSON structure
const DOCUMENTDB_ENGINE = 'mongo';

export interface OtherDatabaseDraft {
  engine: OtherDatabaseEngine | null;
  host: string;
  dbName: string;
  /** As typed; empty for none. */
  port: string;
}

/** Everything the four steps hold. Each database type keeps its own choice while others show. */
export interface StoreSecretForm {
  secretType: SecretType;
  userName: string;
  password: string;
  /** Optional in Playground: the emulator never checks the database. */
  rdsInstance: Database | null;
  docdbCluster: Database | null;
  otherDatabase: OtherDatabaseDraft;
  value: SecretValueDraft;
  /** Null for aws/secretsmanager. */
  kmsKeyId: string | null;
  name: string;
  description: string;
  tags: TagDraft[];
  /** A policy that passed ValidateResourcePolicy, or null. */
  policy: string | null;
  /** The open editor of the policy, or null. */
  policyEdit: PolicyEdit | null;
  replicas: ReplicaRegionDraft[];
  rotation: RotationDraft;
}

export interface SecretTypeErrors {
  userName?: string;
  password?: string;
  port?: string;
  /** The key/value editor shows its own errors; this only marks the step invalid. */
  value?: string;
}

export interface ConfigureErrors {
  name?: string;
  description?: string;
  /** Leaving the step would lose the changes in the open policy editor. */
  hasUnsavedPolicy: boolean;
  /** One entry per tag row. */
  tagKeys: Array<string | null>;
  /** One entry per replica row. */
  replicas: Array<string | null>;
}

export function createDefaultForm(): StoreSecretForm {
  return {
    secretType: 'rds',
    userName: '',
    password: '',
    rdsInstance: null,
    docdbCluster: null,
    otherDatabase: { engine: null, host: '', dbName: '', port: '' },
    value: emptySecretValueDraft(),
    kmsKeyId: null,
    name: '',
    description: '',
    tags: [],
    policy: null,
    policyEdit: null,
    replicas: [],
    rotation: defaultRotationDraft(),
  };
}

export function secretTypeLabel(secretType: SecretType): string {
  return SECRET_TYPE_OPTIONS.find((option) => option.value === secretType)?.label ?? secretType;
}

export function isDatabaseType(secretType: SecretType): boolean {
  return secretType !== 'other';
}

function validatePort(port: string): string | undefined {
  const trimmed = port.trim();
  if (trimmed === '') return undefined;
  const value = Number(trimmed);
  if (!WHOLE_NUMBER.test(trimmed) || value < MIN_PORT || value > MAX_PORT) {
    return `Enter a port from ${MIN_PORT} to ${MAX_PORT}.`;
  }
  return undefined;
}

export function validateSecretTypeStep(form: StoreSecretForm): SecretTypeErrors {
  if (!isDatabaseType(form.secretType)) {
    const valueError = validateSecretValueDraft(form.value);
    return valueError ? { value: valueError } : {};
  }
  const errors: SecretTypeErrors = {};
  if (form.userName.trim() === '') errors.userName = 'Enter a user name.';
  if (form.password === '') errors.password = 'Enter a password.';
  if (form.secretType === 'other-database') {
    const portError = validatePort(form.otherDatabase.port);
    if (portError) errors.port = portError;
  }
  return errors;
}

export function validateSecretName(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed === '') return 'Enter a secret name.';
  if (trimmed.length > MAX_NAME_LENGTH) {
    return `Secret name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  return NAME_PATTERN.test(trimmed) ? undefined : NAME_CONSTRAINT;
}

/** The shared tag checks plus Secrets Manager's limits; "aws:" keys are reserved. */
export function validateSecretTags(tags: TagDraft[]): Array<string | null> {
  const sharedErrors = validateTags(tags);
  return tags.map((tag, index) => {
    if (sharedErrors[index]) return sharedErrors[index];
    const key = tag.key.trim();
    if (key.toLowerCase().startsWith(RESERVED_TAG_PREFIX)) {
      return 'Tag keys can\'t start with "aws:".';
    }
    if (key.length > MAX_TAG_KEY_LENGTH) {
      return `Tag keys can have up to ${MAX_TAG_KEY_LENGTH} characters.`;
    }
    // TagsEditor shows errors under the key only, so a long value is reported there too
    if (tag.value.length > MAX_TAG_VALUE_LENGTH) {
      return `Tag values can have up to ${MAX_TAG_VALUE_LENGTH} characters.`;
    }
    return null;
  });
}

export function validateConfigureStep(form: StoreSecretForm): ConfigureErrors {
  const errors: ConfigureErrors = {
    hasUnsavedPolicy: hasUnsavedPolicy(form.policyEdit),
    tagKeys: validateSecretTags(form.tags),
    replicas: validateReplicaRows(form.replicas),
  };
  const nameError = validateSecretName(form.name);
  if (nameError) errors.name = nameError;
  if (form.description.trim().length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `The description can have at most ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  return errors;
}

function hasConfigureErrors(errors: ConfigureErrors): boolean {
  return (
    errors.name !== undefined ||
    errors.description !== undefined ||
    errors.hasUnsavedPolicy ||
    errors.tagKeys.some(Boolean) ||
    errors.replicas.some(Boolean)
  );
}

export function isStepValid(stepIndex: number, form: StoreSecretForm): boolean {
  switch (stepIndex) {
    case STEP_INDEX.secretType:
      return Object.keys(validateSecretTypeStep(form)).length === 0;
    case STEP_INDEX.configure:
      return !hasConfigureErrors(validateConfigureStep(form));
    case STEP_INDEX.rotation:
      return !hasRotationErrors(validateRotationDraft(rotationOf(form)));
    default:
      return true;
  }
}

/** The first step before beforeStepIndex that cannot be left, or undefined when all can. */
export function findInvalidStep(
  form: StoreSecretForm,
  beforeStepIndex = LAST_STEP_INDEX + 1,
): number | undefined {
  for (let stepIndex = 0; stepIndex < beforeStepIndex; stepIndex += 1) {
    if (!isStepValid(stepIndex, form)) return stepIndex;
  }
  return undefined;
}

/**
 * The value an RDS secret names for an instance engine, as the AWS doc lists them: Aurora engines
 * read as their base engine, edition suffixes are dropped; others are stored as they are.
 */
export function rdsSecretEngine(engine: string): string {
  if (engine === 'postgres' || engine === 'aurora-postgresql') return 'postgres';
  if (engine === 'mysql' || engine === 'aurora-mysql') return 'mysql';
  if (engine.startsWith('oracle-')) return 'oracle';
  if (engine.startsWith('sqlserver-')) return 'sqlserver';
  return engine;
}

function credentials(form: StoreSecretForm): { username: string; password: string } {
  return { username: form.userName.trim(), password: form.password };
}

function rdsSecretValue(form: StoreSecretForm, instance: Database): Record<string, unknown> {
  return {
    ...credentials(form),
    engine: rdsSecretEngine(instance.engine),
    ...(instance.host !== null && { host: instance.host }),
    ...(instance.port !== null && { port: instance.port }),
    ...(instance.dbName && { dbname: instance.dbName }),
    dbInstanceIdentifier: instance.identifier,
  };
}

function docdbSecretValue(form: StoreSecretForm, cluster: Database): Record<string, unknown> {
  return {
    ...credentials(form),
    engine: DOCUMENTDB_ENGINE,
    ...(cluster.host !== null && { host: cluster.host }),
    ...(cluster.port !== null && { port: cluster.port }),
    ssl: true,
    dbClusterIdentifier: cluster.identifier,
  };
}

function otherDatabaseSecretValue(form: StoreSecretForm): Record<string, unknown> {
  const { engine, host, dbName, port } = form.otherDatabase;
  return {
    ...credentials(form),
    ...(engine && { engine }),
    ...(host.trim() && { host: host.trim() }),
    ...(port.trim() && { port: Number(port.trim()) }),
    ...(dbName.trim() && { dbname: dbName.trim() }),
  };
}

/** A database type without a chosen database stores the user name and password only. */
function databaseSecretValue(form: StoreSecretForm): Record<string, unknown> {
  if (form.secretType === 'rds' && form.rdsInstance) return rdsSecretValue(form, form.rdsInstance);
  if (form.secretType === 'docdb' && form.docdbCluster) {
    return docdbSecretValue(form, form.docdbCluster);
  }
  return form.secretType === 'other-database' ? otherDatabaseSecretValue(form) : credentials(form);
}

/** The rotation functions for databases read the engine first, so without one there is no choice. */
export function hasRotationStrategy(form: StoreSecretForm): boolean {
  return isDatabaseType(form.secretType) && 'engine' in databaseSecretValue(form);
}

/** The rotation without a strategy that was chosen before the secret type or database changed. */
export function rotationOf(form: StoreSecretForm): RotationDraft {
  return hasRotationStrategy(form) ? form.rotation : { ...form.rotation, strategy: 'single' };
}

/** The secret that performs the rotation with alternating users, or null. */
export function adminSecretArnOf(form: StoreSecretForm): string | null {
  return form.rotation.enabled ? adminSecretOf(rotationOf(form)) : null;
}

/** The SecretString to store, per the spec's "Secret value JSON" table. */
export function buildSecretString(form: StoreSecretForm): string {
  if (!isDatabaseType(form.secretType)) return secretStringFromDraft(form.value);
  const masterarn = adminSecretArnOf(form);
  return JSON.stringify({ ...databaseSecretValue(form), ...(masterarn && { masterarn }) });
}

/** CreateSecret's input: the default key, an empty description, tags or replicas are omitted. */
export function buildCreateSecretInput(form: StoreSecretForm): CreateSecretInput {
  const description = form.description.trim();
  const tags = toTagMap(form.tags);
  const replicaRegions = toReplicaRegionInputs(form.replicas);
  return {
    name: form.name.trim(),
    ...(description && { description }),
    ...(form.kmsKeyId && { kmsKeyId: form.kmsKeyId }),
    secretString: buildSecretString(form),
    ...(Object.keys(tags).length > 0 && { tags }),
    ...(replicaRegions.length > 0 && { replicaRegions }),
  };
}

/** The RotateSecret input to send after the create, or null while rotation is off. */
export function buildRotationInput(form: StoreSecretForm): RotationInput | null {
  return form.rotation.enabled ? toRotationInput(form.rotation) : null;
}

/** The review's "Tags" lines, "key = value". */
export function formatTagLines(tags: readonly TagDraft[]): string[] {
  return tags.map((tag) => `${tag.key.trim()} = ${tag.value}`);
}

/** The review's "Secret replication": "Disabled", or one Region name per line. */
export function formatReplicationLines(replicas: readonly ReplicaRegionDraft[]): string[] {
  const regions = toReplicaRegionInputs(replicas);
  return regions.length > 0 ? regions.map((replica) => regionName(replica.region)) : ['Disabled'];
}

export function formatDescription(description: string): string {
  return description.trim() || EMPTY_VALUE;
}
