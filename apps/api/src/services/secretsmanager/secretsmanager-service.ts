import {
  CancelRotateSecretCommand,
  CreateSecretCommand,
  DeleteResourcePolicyCommand,
  DeleteSecretCommand,
  DescribeSecretCommand,
  type DescribeSecretCommandOutput,
  GetResourcePolicyCommand,
  GetSecretValueCommand,
  PutResourcePolicyCommand,
  PutSecretValueCommand,
  RemoveRegionsFromReplicationCommand,
  type ReplicationStatusType,
  ReplicateSecretToRegionsCommand,
  RestoreSecretCommand,
  RotateSecretCommand,
  type RotationRulesType,
  type SecretListEntry,
  type SecretsManagerClient,
  type SecretVersionsListEntry,
  type Tag,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateSecretCommand,
  ValidateResourcePolicyCommand,
  paginateListSecretVersionIds,
  paginateListSecrets,
} from '@aws-sdk/client-secrets-manager';
import { assertLoadedPolicy, assertLoadedState } from '../shared/loaded-state.js';
import { withReportedRollback } from '../shared/reported-rollback.js';
import { saveTags, type TagsChange } from '../shared/save-tags.js';
import {
  CURRENT_STAGE,
  readRotationStrategy,
  type RotationStrategyDto,
  type RotationStrategyInput,
  saveRotationStrategy,
} from './rotation-strategy.js';

const MALFORMED_POLICY = 'MalformedPolicyDocumentException';
const SYNTAX_CHECK = 'SyntaxCheck';
const STRATEGY_LEFTOVER = 'The new rotation strategy stays in the value of the secret.';
export interface SecretSummary {
  arn: string;
  name: string;
  description: string;
  /** ISO 8601. */
  createdDate: string | null;
  /** Secrets Manager records the day only (00:00 UTC). */
  lastAccessedDate: string | null;
  lastChangedDate: string | null;
  /** Set while the secret is scheduled for deletion: the time it was marked. */
  deletedDate: string | null;
  /** The service that manages the secret, for example "rds". */
  owningService: string | null;
  primaryRegion: string | null;
  rotationEnabled: boolean;
  tags: Record<string, string>;
}

export interface RotationDto {
  enabled: boolean;
  lambdaArn: string | null;
  automaticallyAfterDays: number | null;
  scheduleExpression: string | null;
  /** For example "3h". */
  duration: string | null;
  lastRotatedDate: string | null;
  nextRotationDate: string | null;
}

export interface ReplicaDto {
  region: string;
  kmsKeyId: string | null;
  /** InSync, Failed or InProgress. */
  status: string | null;
  statusMessage: string | null;
  lastAccessedDate: string | null;
}

export interface SecretDetail extends SecretSummary {
  /** Null for the AWS managed key aws/secretsmanager. */
  kmsKeyId: string | null;
  /** The managed external secret partner id, when one was given. */
  type: string | null;
  rotation: RotationDto;
  replicas: ReplicaDto[];
  /** Version id to its staging labels, for example AWSCURRENT. */
  versionStages: Record<string, string[]>;
}

export interface SecretValueDto {
  versionId: string | null;
  versionStages: string[];
  /** Null for a binary secret or a secret without a value. */
  secretString: string | null;
  isBinary: boolean;
  createdDate: string | null;
}

export interface SecretVersionDto {
  versionId: string;
  stages: string[];
  createdDate: string | null;
  lastAccessedDate: string | null;
}

export interface CreatedSecret {
  arn: string;
  name: string;
  versionId: string | null;
}

export interface ReplicaRegionInput {
  region: string;
  kmsKeyId?: string | undefined;
}

export interface CreateSecretInput {
  name: string;
  description?: string | undefined;
  kmsKeyId?: string | undefined;
  secretString: string;
  tags?: Record<string, string> | undefined;
  replicaRegions?: ReplicaRegionInput[] | undefined;
}

export interface UpdateSecretInput {
  description?: string | undefined;
  kmsKeyId?: string | undefined;
}

export interface RotationRulesInput {
  automaticallyAfterDays?: number | undefined;
  scheduleExpression?: string | undefined;
  duration?: string | undefined;
}

/** What a rotation save replaces, as the page showed it. */
export type LoadedRotation = Pick<
  RotationDto,
  'enabled' | 'automaticallyAfterDays' | 'scheduleExpression' | 'duration'
> &
  Partial<Pick<RotationDto, 'lambdaArn'>>;

export interface RotationInput {
  /** Without it, the function stays. */
  lambdaArn?: string;
  /** All the rules, as RotateSecret replaces them together. Without them, they stay. */
  rules?: RotationRulesInput;
  rotateImmediately: boolean;
  loaded?: LoadedRotation;
  /** Without it, the strategy and the value that holds it stay. */
  strategy?: RotationStrategyInput;
}

/** What the rotation form edits. */
export interface RotationSettingsDto extends RotationDto {
  /** Null when the secret has no value of a database. */
  strategy: RotationStrategyDto | null;
  /** Why the value could not be read, for example because its key is disabled. */
  strategyError: string | null;
}

export interface SecretValueInput {
  secretString: string;
  /** The version that the new value was made from. */
  loaded?: { versionId: string | null };
}

export interface PolicyInput {
  policy: string;
  /** The policy that the editor was opened with, null for none. */
  loaded?: string | null;
}

export type DeleteSecretInput = { force: true } | { force: false; recoveryWindowInDays: number };

export interface PolicyValidationDto {
  valid: boolean;
  errors: Array<{ check: string; message: string }>;
}

function toIso(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

function toTagMap(tags: Tag[] | undefined): Record<string, string> {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

function toTagList(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

export function toSecretSummary(entry: SecretListEntry): SecretSummary {
  return {
    arn: entry.ARN ?? '',
    name: entry.Name ?? '',
    description: entry.Description ?? '',
    createdDate: toIso(entry.CreatedDate),
    lastAccessedDate: toIso(entry.LastAccessedDate),
    lastChangedDate: toIso(entry.LastChangedDate),
    deletedDate: toIso(entry.DeletedDate),
    owningService: entry.OwningService ?? null,
    primaryRegion: entry.PrimaryRegion ?? null,
    rotationEnabled: entry.RotationEnabled ?? false,
    tags: toTagMap(entry.Tags),
  };
}

function toRotation(secret: DescribeSecretCommandOutput): RotationDto {
  const rules = secret.RotationRules;
  return {
    enabled: secret.RotationEnabled ?? false,
    lambdaArn: secret.RotationLambdaARN ?? null,
    automaticallyAfterDays: rules?.AutomaticallyAfterDays ?? null,
    scheduleExpression: rules?.ScheduleExpression ?? null,
    duration: rules?.Duration ?? null,
    lastRotatedDate: toIso(secret.LastRotatedDate),
    nextRotationDate: toIso(secret.NextRotationDate),
  };
}

export function toReplica(status: ReplicationStatusType): ReplicaDto {
  return {
    region: status.Region ?? '',
    kmsKeyId: status.KmsKeyId ?? null,
    status: status.Status ?? null,
    statusMessage: status.StatusMessage ?? null,
    lastAccessedDate: toIso(status.LastAccessedDate),
  };
}

export function toSecretDetail(secret: DescribeSecretCommandOutput): SecretDetail {
  return {
    arn: secret.ARN ?? '',
    name: secret.Name ?? '',
    description: secret.Description ?? '',
    createdDate: toIso(secret.CreatedDate),
    lastAccessedDate: toIso(secret.LastAccessedDate),
    lastChangedDate: toIso(secret.LastChangedDate),
    deletedDate: toIso(secret.DeletedDate),
    owningService: secret.OwningService ?? null,
    primaryRegion: secret.PrimaryRegion ?? null,
    rotationEnabled: secret.RotationEnabled ?? false,
    tags: toTagMap(secret.Tags),
    kmsKeyId: secret.KmsKeyId ?? null,
    type: secret.Type ?? null,
    rotation: toRotation(secret),
    replicas: (secret.ReplicationStatus ?? []).map(toReplica),
    versionStages: secret.VersionIdsToStages ?? {},
  };
}

export function toSecretVersion(entry: SecretVersionsListEntry): SecretVersionDto {
  return {
    versionId: entry.VersionId ?? '',
    stages: entry.VersionStages ?? [],
    createdDate: toIso(entry.CreatedDate),
    lastAccessedDate: toIso(entry.LastAccessedDate),
  };
}

function currentVersionId(secret: DescribeSecretCommandOutput): string | null {
  const current = Object.entries(secret.VersionIdsToStages ?? {}).find(([, stages]) =>
    stages.includes(CURRENT_STAGE),
  );
  return current?.[0] ?? null;
}

/** What a save replaces: RotateSecret turns rotation on, and sets the function and the rules. */
function replacedRotation(
  { enabled, lambdaArn, ...rules }: LoadedRotation,
  input: RotationInput,
): Partial<LoadedRotation> {
  const { automaticallyAfterDays, scheduleExpression, duration } = rules;
  const isFunctionCompared = input.lambdaArn !== undefined && input.loaded?.lambdaArn !== undefined;
  return {
    enabled,
    ...(isFunctionCompared && { lambdaArn }),
    // The schedule and its window belong together
    ...(input.rules && { automaticallyAfterDays, scheduleExpression, duration }),
  };
}

function toRotationRules(rules: RotationRulesInput): RotationRulesType {
  return {
    ...(rules.automaticallyAfterDays !== undefined && {
      AutomaticallyAfterDays: rules.automaticallyAfterDays,
    }),
    ...(rules.scheduleExpression !== undefined && { ScheduleExpression: rules.scheduleExpression }),
    ...(rules.duration !== undefined && { Duration: rules.duration }),
  };
}

function toReplicaRegions(regions: ReplicaRegionInput[]) {
  return regions.map(({ region, kmsKeyId }) => ({
    Region: region,
    ...(kmsKeyId !== undefined && { KmsKeyId: kmsKeyId }),
  }));
}

function isErrorNamed(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

export interface SecretsManagerServiceOptions {
  getClient: () => SecretsManagerClient;
}

export function createSecretsManagerService({ getClient }: SecretsManagerServiceOptions) {
  async function listSecrets(includePlannedDeletion: boolean): Promise<SecretSummary[]> {
    const secrets: SecretSummary[] = [];
    const pages = paginateListSecrets(
      { client: getClient() },
      { IncludePlannedDeletion: includePlannedDeletion },
    );
    for await (const page of pages) {
      secrets.push(...(page.SecretList ?? []).map(toSecretSummary));
    }
    return secrets;
  }

  async function countSecrets(): Promise<number> {
    return (await listSecrets(false)).length;
  }

  async function createSecret(input: CreateSecretInput): Promise<CreatedSecret> {
    const tags = input.tags ?? {};
    const output = await getClient().send(
      new CreateSecretCommand({
        Name: input.name,
        SecretString: input.secretString,
        ...(input.description && { Description: input.description }),
        ...(input.kmsKeyId && { KmsKeyId: input.kmsKeyId }),
        ...(Object.keys(tags).length > 0 && { Tags: toTagList(tags) }),
        ...(input.replicaRegions?.length && {
          AddReplicaRegions: toReplicaRegions(input.replicaRegions),
        }),
      }),
    );
    return {
      arn: output.ARN ?? '',
      name: output.Name ?? input.name,
      versionId: output.VersionId ?? null,
    };
  }

  function describeSecret(secretId: string): Promise<DescribeSecretCommandOutput> {
    return getClient().send(new DescribeSecretCommand({ SecretId: secretId }));
  }

  async function getSecret(secretId: string): Promise<SecretDetail> {
    return toSecretDetail(await describeSecret(secretId));
  }

  async function updateSecret(secretId: string, input: UpdateSecretInput): Promise<void> {
    await getClient().send(
      new UpdateSecretCommand({
        SecretId: secretId,
        ...(input.description !== undefined && { Description: input.description }),
        ...(input.kmsKeyId !== undefined && { KmsKeyId: input.kmsKeyId }),
      }),
    );
  }

  /** Answers the date the secret will be deleted on (now, when forced). */
  async function deleteSecret(
    secretId: string,
    input: DeleteSecretInput,
  ): Promise<{ deletionDate: string | null }> {
    const output = await getClient().send(
      new DeleteSecretCommand({
        SecretId: secretId,
        ...(input.force
          ? { ForceDeleteWithoutRecovery: true }
          : { RecoveryWindowInDays: input.recoveryWindowInDays }),
      }),
    );
    return { deletionDate: toIso(output.DeletionDate) };
  }

  async function restoreSecret(secretId: string): Promise<void> {
    await getClient().send(new RestoreSecretCommand({ SecretId: secretId }));
  }

  async function getSecretValue(secretId: string, versionId?: string): Promise<SecretValueDto> {
    const output = await getClient().send(
      new GetSecretValueCommand({ SecretId: secretId, ...(versionId && { VersionId: versionId }) }),
    );
    return {
      versionId: output.VersionId ?? null,
      versionStages: output.VersionStages ?? [],
      secretString: output.SecretString ?? null,
      isBinary: output.SecretBinary !== undefined && output.SecretString === undefined,
      createdDate: toIso(output.CreatedDate),
    };
  }

  /** Compares the version only: the value itself is not read for it. */
  async function putSecretValue(
    secretId: string,
    { secretString, loaded }: SecretValueInput,
  ): Promise<void> {
    if (loaded) {
      const versionId = currentVersionId(await describeSecret(secretId));
      assertLoadedState(`The value of ${secretId}`, loaded.versionId, versionId);
    }
    await getClient().send(
      new PutSecretValueCommand({ SecretId: secretId, SecretString: secretString }),
    );
  }

  async function listVersions(secretId: string): Promise<SecretVersionDto[]> {
    const versions: SecretVersionDto[] = [];
    const pages = paginateListSecretVersionIds(
      { client: getClient() },
      { SecretId: secretId, IncludeDeprecated: true },
    );
    for await (const page of pages) versions.push(...(page.Versions ?? []).map(toSecretVersion));
    return versions;
  }

  async function getPolicy(secretId: string): Promise<string | null> {
    const output = await getClient().send(new GetResourcePolicyCommand({ SecretId: secretId }));
    return output.ResourcePolicy ?? null;
  }

  async function putPolicy(secretId: string, { policy, loaded }: PolicyInput): Promise<void> {
    if (loaded !== undefined) {
      const current = await getPolicy(secretId);
      assertLoadedPolicy(`The resource policy of ${secretId}`, loaded, current);
    }
    await getClient().send(
      new PutResourcePolicyCommand({
        SecretId: secretId,
        ResourcePolicy: policy,
        BlockPublicPolicy: true,
      }),
    );
  }

  async function deletePolicy(secretId: string): Promise<void> {
    await getClient().send(new DeleteResourcePolicyCommand({ SecretId: secretId }));
  }

  /** A syntax error is a validation result here, not a failed request. */
  async function validatePolicy(policy: string, secretId?: string): Promise<PolicyValidationDto> {
    try {
      const output = await getClient().send(
        new ValidateResourcePolicyCommand({
          ResourcePolicy: policy,
          ...(secretId && { SecretId: secretId }),
        }),
      );
      return {
        valid: output.PolicyValidationPassed ?? false,
        errors: (output.ValidationErrors ?? []).map((error) => ({
          check: error.CheckName ?? '',
          message: error.ErrorMessage ?? '',
        })),
      };
    } catch (error) {
      if (!isErrorNamed(error, MALFORMED_POLICY)) throw error;
      return { valid: false, errors: [{ check: SYNTAX_CHECK, message: (error as Error).message }] };
    }
  }

  async function getRotationSettings(secretId: string): Promise<RotationSettingsDto> {
    const secret = await describeSecret(secretId);
    const settings = { ...toRotation(secret), strategy: null, strategyError: null };
    if (currentVersionId(secret) === null) return settings;
    try {
      return { ...settings, strategy: await readRotationStrategy(getClient(), secretId) };
    } catch (error) {
      // The other settings can still be edited
      return { ...settings, strategyError: (error as Error).message };
    }
  }

  /**
   * The strategy goes first: a rotation that starts at once reads it from the value. When Secrets
   * Manager then refuses the rotation, the secret gets its old version back.
   */
  async function configureRotation(secretId: string, input: RotationInput): Promise<void> {
    const { strategy, loaded } = input;
    const secret = strategy || loaded ? await describeSecret(secretId) : undefined;
    if (secret && loaded) {
      assertLoadedState(
        `The rotation of ${secretId}`,
        replacedRotation(loaded, input),
        replacedRotation(toRotation(secret), input),
      );
    }
    await withReportedRollback(STRATEGY_LEFTOVER, async (onFailure) => {
      if (secret && strategy) {
        await saveRotationStrategy(getClient(), secretId, strategy, secret, onFailure);
      }
      await getClient().send(
        new RotateSecretCommand({
          SecretId: secretId,
          ...(input.lambdaArn !== undefined && { RotationLambdaARN: input.lambdaArn }),
          ...(input.rules && { RotationRules: toRotationRules(input.rules) }),
          RotateImmediately: input.rotateImmediately,
        }),
      );
    });
  }

  async function rotateImmediately(secretId: string): Promise<void> {
    await getClient().send(new RotateSecretCommand({ SecretId: secretId }));
  }

  async function cancelRotation(secretId: string): Promise<void> {
    await getClient().send(new CancelRotateSecretCommand({ SecretId: secretId }));
  }

  async function addReplicas(secretId: string, regions: ReplicaRegionInput[]): Promise<void> {
    await getClient().send(
      new ReplicateSecretToRegionsCommand({
        SecretId: secretId,
        AddReplicaRegions: toReplicaRegions(regions),
      }),
    );
  }

  async function removeReplicas(secretId: string, regions: string[]): Promise<void> {
    await getClient().send(
      new RemoveRegionsFromReplicationCommand({
        SecretId: secretId,
        RemoveReplicaRegions: regions,
      }),
    );
  }

  async function setTags(secretId: string, change: TagsChange): Promise<void> {
    const current = toTagMap((await describeSecret(secretId)).Tags);
    await saveTags(current, change, {
      remove: (keys) =>
        getClient().send(new UntagResourceCommand({ SecretId: secretId, TagKeys: keys })),
      set: (tags) =>
        getClient().send(new TagResourceCommand({ SecretId: secretId, Tags: toTagList(tags) })),
    });
  }

  return {
    listSecrets,
    countSecrets,
    createSecret,
    getSecret,
    updateSecret,
    deleteSecret,
    restoreSecret,
    getSecretValue,
    putSecretValue,
    listVersions,
    getPolicy,
    putPolicy,
    deletePolicy,
    validatePolicy,
    getRotationSettings,
    configureRotation,
    rotateImmediately,
    cancelRotation,
    addReplicas,
    removeReplicas,
    setTags,
  };
}

export type SecretsManagerService = ReturnType<typeof createSecretsManagerService>;
