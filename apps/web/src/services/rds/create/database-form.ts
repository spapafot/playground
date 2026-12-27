import { errorsOfChanges } from '../../../utils/edited-form';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { isAuroraEngine } from '../rds-format';
import type { DbCluster, DbInstance, EngineVersion, ServedEngine } from '../rds-types';
import {
  ADVANCED_RETENTION_DAYS,
  type ClassFilter,
  DEFAULT_RETENTION_DAYS,
  defaultMasterUsername,
  defaultPort,
} from './create-format';
import {
  formatNumber,
  isValidWindowStart,
  NO_PREFERENCE_WINDOW,
  parseBackupWindow,
  parseMaintenanceWindow,
  toBackupWindow,
  toMaintenanceWindow,
  validateDatabaseName,
  validateIdentifier,
  validateMasterUsername,
  validatePassword,
  validatePasswordConfirmation,
  validateWholeNumber,
  type WindowValue,
} from './create-rules';
import type {
  AuroraStorageType,
  ClusterInstanceRequest,
  CreateClusterRequest,
  CreateInstanceRequest,
  InstanceSettingsRequest,
  MonitoringRequest,
  ServerlessV2Scaling,
  StorageOption,
} from './create-types';

export type Template = 'production' | 'dev-test' | 'sandbox';
export type CreationMethod = 'full' | 'easy';
export type Deployment = 'multi-az-instance' | 'single-az';
export type Scalability = 'serverless' | 'provisioned';
export type CredentialsManagement = 'secrets-manager' | 'self-managed';
export type MonitoringMode = 'advanced' | 'standard';
export type AuroraEncryption = 'aws-owned' | 'aws-managed' | 'customer-managed';

/**
 * Everything the create, modify, replica and restore forms edit. Numbers stay strings while
 * they are typed; an empty picker value ('') means the console's default choice.
 */
export interface DatabaseForm {
  engine: ServedEngine;
  creationMethod: CreationMethod;
  template: Template;
  deployment: Deployment;
  createAuroraReplica: boolean;
  scalability: Scalability;
  minCapacity: string;
  maxCapacity: string;
  engineVersion: string;
  identifier: string;
  masterUsername: string;
  credentials: CredentialsManagement;
  secretKmsKeyId: string;
  autoGeneratePassword: boolean;
  password: string;
  confirmPassword: string;
  /** Modify only: "New master password" is typed only when this is on. */
  changePassword: boolean;
  iamAuthentication: boolean;
  classFilter: ClassFilter;
  instanceClass: string;
  storageType: string;
  allocatedStorage: string;
  iops: string;
  throughput: string;
  storageAutoscaling: boolean;
  maxAllocatedStorage: string;
  auroraStorageType: AuroraStorageType;
  vpcId: string | null;
  subnetGroupName: string;
  publiclyAccessible: boolean;
  securityGroupIds: string[];
  availabilityZone: string | null;
  caCertificate: string;
  enableDataApi: boolean;
  port: string;
  tags: TagDraft[];
  monitoringMode: MonitoringMode;
  performanceInsights: boolean;
  piRetention: number;
  piKmsKeyId: string;
  logExports: string[];
  databaseName: string;
  parameterGroupName: string;
  clusterParameterGroupName: string;
  optionGroupName: string;
  /** '' is "No preference", otherwise the tier 0 to 15. */
  failoverPriority: string;
  backupEnabled: boolean;
  backupRetention: number;
  backupWindow: WindowValue;
  copyTagsToSnapshot: boolean;
  encryptionEnabled: boolean;
  kmsKeyId: string;
  auroraEncryption: AuroraEncryption;
  autoMinorVersionUpgrade: boolean;
  maintenanceWindow: WindowValue;
  deletionProtection: boolean;
}

export type FormField =
  | 'identifier'
  | 'masterUsername'
  | 'password'
  | 'confirmPassword'
  | 'instanceClass'
  | 'allocatedStorage'
  | 'iops'
  | 'throughput'
  | 'maxAllocatedStorage'
  | 'minCapacity'
  | 'maxCapacity'
  | 'databaseName'
  | 'port'
  | 'kmsKeyId'
  | 'backupWindow'
  | 'maintenanceWindow'
  | 'restoreTime';

export type FormErrors = Partial<Record<FormField, string>> & { tags?: Array<string | null> };

export type FormUpdate = (patch: Partial<DatabaseForm>) => void;

const DEFAULT_IDENTIFIER = 'database-1';
const DEFAULT_RETENTION_DAYS_BACKUP = 7;
const SANDBOX_RETENTION_DAYS = 1;
const PRODUCTION_STORAGE_GIB = '100';
const DEV_STORAGE_GIB = '20';
const DEFAULT_MAX_STORAGE_GIB = '1000';
const DEFAULT_MIN_ACU = '0.5';
const DEFAULT_MAX_ACU = '16';
/** gp3 below this size has the baseline 3,000 IOPS and 125 MiBps, with no fields to set. */
export const GP3_ADVANCED_MIN_GIB = 400;
// gp3 from 400 GiB starts at 12,000 IOPS and 500 MiBps for these engines
const GP3_LARGE_BASELINE_IOPS = '12000';
const GP3_LARGE_BASELINE_THROUGHPUT = '500';
const PROVISIONED_DEFAULT_IOPS = '3000';
// 10% headroom, in tenths so the product stays exact (100 * 1.1 is 110.00000000000001)
const AUTOSCALING_HEADROOM_TENTHS = 11;
const TENTHS = 10;
const MIN_PORT = 1150;
const MAX_PORT = 65535;
const MAX_ACU = 256;
const ACU_STEP = 0.5;

/** What a template sets, as the console does when it is chosen. */
export function templateDefaults(engine: ServedEngine, template: Template): Partial<DatabaseForm> {
  const aurora = isAuroraEngine(engine);
  if (template === 'production') {
    return {
      template,
      deployment: 'multi-az-instance',
      createAuroraReplica: true,
      scalability: 'provisioned',
      classFilter: aurora ? 'memory' : 'standard',
      instanceClass: '',
      storageType: 'io2',
      allocatedStorage: PRODUCTION_STORAGE_GIB,
      iops: PROVISIONED_DEFAULT_IOPS,
      auroraStorageType: 'aurora-iopt1',
      monitoringMode: 'advanced',
      performanceInsights: true,
      piRetention: ADVANCED_RETENTION_DAYS,
      backupRetention: DEFAULT_RETENTION_DAYS_BACKUP,
      deletionProtection: true,
    };
  }
  return {
    template,
    deployment: 'single-az',
    createAuroraReplica: false,
    scalability: 'provisioned',
    classFilter: 'burstable',
    instanceClass: '',
    storageType: 'gp3',
    allocatedStorage: DEV_STORAGE_GIB,
    iops: '',
    throughput: '',
    auroraStorageType: 'aurora',
    monitoringMode: 'standard',
    performanceInsights: false,
    piRetention: DEFAULT_RETENTION_DAYS,
    backupRetention:
      template === 'sandbox' ? SANDBOX_RETENTION_DAYS : DEFAULT_RETENTION_DAYS_BACKUP,
    deletionProtection: false,
  };
}

/** Switching the engine resets what depends on it, then reapplies the template. */
export function engineDefaults(engine: ServedEngine, template: Template): Partial<DatabaseForm> {
  const effectiveTemplate =
    isAuroraEngine(engine) && template === 'sandbox' ? 'dev-test' : template;
  return {
    engine,
    engineVersion: '',
    masterUsername: defaultMasterUsername(engine),
    port: String(defaultPort(engine)),
    parameterGroupName: '',
    clusterParameterGroupName: '',
    optionGroupName: '',
    logExports: [],
    ...templateDefaults(engine, effectiveTemplate),
  };
}

export function initialCreateForm(engine: ServedEngine = 'postgres'): DatabaseForm {
  const base: DatabaseForm = {
    engine,
    creationMethod: 'full',
    template: 'production',
    deployment: 'multi-az-instance',
    createAuroraReplica: true,
    scalability: 'provisioned',
    minCapacity: DEFAULT_MIN_ACU,
    maxCapacity: DEFAULT_MAX_ACU,
    engineVersion: '',
    identifier: DEFAULT_IDENTIFIER,
    masterUsername: defaultMasterUsername(engine),
    credentials: 'secrets-manager',
    secretKmsKeyId: '',
    autoGeneratePassword: false,
    password: '',
    confirmPassword: '',
    changePassword: false,
    iamAuthentication: false,
    classFilter: 'standard',
    instanceClass: '',
    storageType: 'gp3',
    allocatedStorage: DEV_STORAGE_GIB,
    iops: '',
    throughput: '',
    storageAutoscaling: true,
    maxAllocatedStorage: DEFAULT_MAX_STORAGE_GIB,
    auroraStorageType: 'aurora-iopt1',
    vpcId: null,
    subnetGroupName: '',
    publiclyAccessible: false,
    securityGroupIds: [],
    availabilityZone: null,
    caCertificate: '',
    enableDataApi: false,
    port: String(defaultPort(engine)),
    tags: [],
    monitoringMode: 'advanced',
    performanceInsights: true,
    piRetention: ADVANCED_RETENTION_DAYS,
    piKmsKeyId: '',
    logExports: [],
    databaseName: '',
    parameterGroupName: '',
    clusterParameterGroupName: '',
    optionGroupName: '',
    failoverPriority: '',
    backupEnabled: true,
    backupRetention: DEFAULT_RETENTION_DAYS_BACKUP,
    backupWindow: NO_PREFERENCE_WINDOW,
    copyTagsToSnapshot: true,
    encryptionEnabled: true,
    kmsKeyId: '',
    auroraEncryption: 'aws-managed',
    autoMinorVersionUpgrade: true,
    maintenanceWindow: NO_PREFERENCE_WINDOW,
    deletionProtection: true,
  };
  return { ...base, ...templateDefaults(engine, 'production') };
}

/** The IOPS and throughput a storage type starts with once its fields show. */
function gp3Baseline(allocatedStorage: number): Pick<DatabaseForm, 'iops' | 'throughput'> {
  return allocatedStorage >= GP3_ADVANCED_MIN_GIB
    ? { iops: GP3_LARGE_BASELINE_IOPS, throughput: GP3_LARGE_BASELINE_THROUGHPUT }
    : { iops: '', throughput: '' };
}

export function defaultIops(storageType: string): string {
  return storageType === 'gp3' ? GP3_LARGE_BASELINE_IOPS : PROVISIONED_DEFAULT_IOPS;
}

export function defaultThroughput(): string {
  return GP3_LARGE_BASELINE_THROUGHPUT;
}

/** The Easy create sizes ("DB instance size"). */
export interface EasySize {
  template: Template;
  instanceClass: string;
  allocatedStorage: number | null;
}

export function easySizes(engine: ServedEngine): EasySize[] {
  if (isAuroraEngine(engine)) {
    return [
      { template: 'production', instanceClass: 'db.r7g.xlarge', allocatedStorage: null },
      { template: 'dev-test', instanceClass: 'db.t4g.medium', allocatedStorage: null },
    ];
  }
  return [
    { template: 'production', instanceClass: 'db.r7g.xlarge', allocatedStorage: 400 },
    { template: 'dev-test', instanceClass: 'db.r7g.large', allocatedStorage: 200 },
    { template: 'sandbox', instanceClass: 'db.t4g.micro', allocatedStorage: 20 },
  ];
}

/**
 * Easy create keeps the identifier, the credentials and the size, and sets everything else to
 * the defaults its "View default settings for Easy create" table lists.
 */
export function easyCreateForm(form: DatabaseForm): DatabaseForm {
  const sizes = easySizes(form.engine);
  const size = sizes.find((option) => option.template === form.template) ?? sizes[0];
  const defaults = initialCreateForm(form.engine);
  return {
    ...defaults,
    engine: form.engine,
    creationMethod: 'easy',
    template: form.template,
    engineVersion: form.engineVersion,
    identifier: form.identifier,
    masterUsername: form.masterUsername,
    credentials: form.credentials,
    secretKmsKeyId: form.secretKmsKeyId,
    autoGeneratePassword: form.autoGeneratePassword,
    password: form.password,
    confirmPassword: form.confirmPassword,
    deployment: 'single-az',
    createAuroraReplica: false,
    scalability: 'provisioned',
    instanceClass: size?.instanceClass ?? '',
    storageType: 'gp3',
    allocatedStorage: String(size?.allocatedStorage ?? DEV_STORAGE_GIB),
    ...gp3Baseline(size?.allocatedStorage ?? 0),
    storageAutoscaling: false,
    auroraStorageType: 'aurora',
    monitoringMode: 'standard',
    performanceInsights: false,
    piRetention: DEFAULT_RETENTION_DAYS,
    deletionProtection: false,
  };
}

/** The size and IOPS limits of the chosen storage type; several ranges on Modify. */
export interface StorageLimits {
  sizeRanges: { from: number; to: number }[];
  supportsIops: boolean;
  iops: { from: number; to: number } | null;
  iopsPerGib: { from: number; to: number } | null;
  supportsThroughput: boolean;
  throughput: { from: number; to: number } | null;
  supportsStorageAutoscaling: boolean;
}

function range(from: number | null, to: number | null): { from: number; to: number } | null {
  return from === null || to === null ? null : { from, to };
}

export function storageLimitsFromOption(option: StorageOption | undefined): StorageLimits | null {
  if (!option) return null;
  const size = range(option.minStorage, option.maxStorage);
  return {
    sizeRanges: size ? [size] : [],
    supportsIops: option.supportsIops,
    iops: range(option.minIops, option.maxIops),
    iopsPerGib: range(option.minIopsPerGib, option.maxIopsPerGib),
    supportsThroughput: option.supportsThroughput,
    throughput: range(option.minThroughput, option.maxThroughput),
    supportsStorageAutoscaling: option.supportsStorageAutoscaling,
  };
}

export function storageSizeBounds(limits: StorageLimits): { min: number; max: number } | null {
  if (limits.sizeRanges.length === 0) return null;
  return {
    min: Math.min(...limits.sizeRanges.map((size) => size.from)),
    max: Math.max(...limits.sizeRanges.map((size) => size.to)),
  };
}

export function allocatedStorageConstraint(limits: StorageLimits | null): string | undefined {
  const bounds = limits ? storageSizeBounds(limits) : null;
  if (!bounds) return undefined;
  return `Allocated storage value must be ${formatNumber(bounds.min)} GiB to ${formatNumber(bounds.max)} GiB`;
}

export function iopsConstraint(limits: StorageLimits | null): string | undefined {
  if (!limits?.iops) return undefined;
  const ratio = limits.iopsPerGib
    ? ` The IOPS to GiB ratio must be between ${limits.iopsPerGib.from} and ${formatNumber(limits.iopsPerGib.to)}`
    : '';
  return `Provisioned IOPS value must be ${formatNumber(limits.iops.from)} IOPS to ${formatNumber(limits.iops.to)} IOPS.${ratio}`;
}

export function throughputConstraint(limits: StorageLimits | null): string | undefined {
  if (!limits?.throughput) return undefined;
  return `Storage throughput value must be ${formatNumber(limits.throughput.from)} MiBps to ${formatNumber(limits.throughput.to)} MiBps.`;
}

/** The smallest threshold the console accepts: 10% above the allocated storage. */
export function minimumStorageThreshold(allocatedStorage: string): number {
  const allocated = Number(allocatedStorage) || 0;
  return Math.max(allocated + 1, Math.ceil((allocated * AUTOSCALING_HEADROOM_TENTHS) / TENTHS));
}

export function storageThresholdConstraint(
  allocatedStorage: string,
  limits: StorageLimits | null,
): string {
  const max = (limits && storageSizeBounds(limits)?.max) ?? 0;
  return `The minimum value is ${formatNumber(minimumStorageThreshold(allocatedStorage))} GiB and the maximum value is ${formatNumber(max)} GiB`;
}

/** Whether the IOPS field shows: io1/io2 always, gp3 from 400 GiB. */
export function showsIops(form: DatabaseForm, limits: StorageLimits | null): boolean {
  if (!limits?.supportsIops) return false;
  if (form.storageType !== 'gp3') return true;
  return Number(form.allocatedStorage) >= GP3_ADVANCED_MIN_GIB;
}

export function showsThroughput(form: DatabaseForm, limits: StorageLimits | null): boolean {
  return Boolean(limits?.supportsThroughput) && showsIops(form, limits);
}

export interface ValidationScope {
  kind: 'instance' | 'cluster';
  /** Identifier, credentials and so on are checked only where the page shows them. */
  credentials: 'create' | 'modify' | 'none';
  storage: boolean;
  storageLimits: StorageLimits | null;
  /** The instance class must be chosen (provisioned instances). */
  instanceClass: boolean;
  serverlessCapacity: boolean;
  databaseName: boolean;
  port: boolean;
  windows: boolean;
  tags: boolean;
}

function validateStorage(form: DatabaseForm, limits: StorageLimits | null, errors: FormErrors) {
  if (!limits) return;
  const message = allocatedStorageConstraint(limits) ?? 'Enter the allocated storage.';
  const allocated = Number(form.allocatedStorage);
  const inRange = limits.sizeRanges.some((size) => allocated >= size.from && allocated <= size.to);
  if (!/^\d+$/.test(form.allocatedStorage.trim()) || !inRange) {
    errors.allocatedStorage = message;
  }
  if (showsIops(form, limits) && limits.iops) {
    const iopsMessage = iopsConstraint(limits) ?? '';
    const iopsError = validateWholeNumber(form.iops, limits.iops.from, limits.iops.to, iopsMessage);
    const ratio = Number(form.iops) / (allocated || 1);
    const ratioOk =
      !limits.iopsPerGib || (ratio >= limits.iopsPerGib.from && ratio <= limits.iopsPerGib.to);
    if (iopsError || !ratioOk) errors.iops = iopsMessage;
  }
  if (showsThroughput(form, limits) && limits.throughput) {
    const throughputError = validateWholeNumber(
      form.throughput,
      limits.throughput.from,
      limits.throughput.to,
      throughputConstraint(limits) ?? '',
    );
    if (throughputError) errors.throughput = throughputError;
  }
  if (form.storageAutoscaling) {
    const max = storageSizeBounds(limits)?.max ?? 0;
    const thresholdError = validateWholeNumber(
      form.maxAllocatedStorage,
      minimumStorageThreshold(form.allocatedStorage),
      max,
      storageThresholdConstraint(form.allocatedStorage, limits),
    );
    if (thresholdError) errors.maxAllocatedStorage = thresholdError;
  }
}

function validateCapacity(form: DatabaseForm, errors: FormErrors) {
  const capacityMessage = 'Enter a capacity from 0 to 256 ACUs in steps of 0.5.';
  const isCapacity = (value: string) => {
    const number = Number(value);
    return (
      value.trim() !== '' &&
      Number.isFinite(number) &&
      number >= 0 &&
      number <= MAX_ACU &&
      number % ACU_STEP === 0
    );
  };
  if (!isCapacity(form.minCapacity)) errors.minCapacity = capacityMessage;
  if (!isCapacity(form.maxCapacity) || Number(form.maxCapacity) < 1) {
    errors.maxCapacity = 'Enter a capacity from 1 to 256 ACUs in steps of 0.5.';
  }
  if (!errors.minCapacity && !errors.maxCapacity) {
    if (Number(form.minCapacity) > Number(form.maxCapacity)) {
      errors.minCapacity = 'Minimum capacity must be less than or equal to maximum capacity.';
    }
  }
}

function validateCredentials(form: DatabaseForm, scope: ValidationScope, errors: FormErrors) {
  if (scope.credentials === 'create') {
    const usernameError = validateMasterUsername(form.masterUsername);
    if (usernameError) errors.masterUsername = usernameError;
  }
  const typesPassword =
    form.credentials === 'self-managed' &&
    !form.autoGeneratePassword &&
    (scope.credentials === 'create' || form.changePassword);
  if (scope.credentials !== 'none' && typesPassword) {
    const passwordError = validatePassword(form.password, form.engine);
    if (passwordError) errors.password = passwordError;
    const confirmError = validatePasswordConfirmation(form.password, form.confirmPassword);
    if (!passwordError && confirmError) errors.confirmPassword = confirmError;
  }
}

/** The inline errors of the fields the page shows; empty when the form can be sent. */
export function validateDatabaseForm(form: DatabaseForm, scope: ValidationScope): FormErrors {
  const errors: FormErrors = {};
  const identifierError = validateIdentifier(form.identifier, scope.kind);
  if (identifierError) errors.identifier = identifierError;
  validateCredentials(form, scope, errors);
  if (scope.instanceClass && !form.instanceClass)
    errors.instanceClass = 'Choose a DB instance class.';
  if (scope.storage) validateStorage(form, scope.storageLimits, errors);
  if (scope.serverlessCapacity) validateCapacity(form, errors);
  if (scope.databaseName) {
    const nameError = validateDatabaseName(form.databaseName, form.engine);
    if (nameError) errors.databaseName = nameError;
  }
  if (scope.port) {
    const portError = validateWholeNumber(
      form.port,
      MIN_PORT,
      MAX_PORT,
      'The port must be a number from 1150 to 65535.',
    );
    if (portError) errors.port = portError;
  }
  if (scope.windows) {
    if (form.backupWindow.choose && !isValidWindowStart(form.backupWindow.start)) {
      errors.backupWindow = 'Enter a start time as hh:mm.';
    }
    if (form.maintenanceWindow.choose && !isValidWindowStart(form.maintenanceWindow.start)) {
      errors.maintenanceWindow = 'Enter a start time as hh:mm.';
    }
  }
  if (
    isAuroraEngine(form.engine) &&
    form.auroraEncryption === 'customer-managed' &&
    !form.kmsKeyId
  ) {
    errors.kmsKeyId = 'Choose a KMS key.';
  }
  if (scope.tags) {
    const tagErrors = validateTags(form.tags);
    if (tagErrors.some(Boolean)) errors.tags = tagErrors;
  }
  return errors;
}

/** The errors of Modify, without those about stored settings that the user left alone. */
export function modifyErrors(
  initial: DatabaseForm,
  form: DatabaseForm,
  scope: ValidationScope,
): FormErrors {
  return errorsOfChanges(validateDatabaseForm(form, scope), form, initial, {
    confirmPassword: ['password', 'confirmPassword', 'changePassword'],
    password: ['password', 'changePassword'],
    minCapacity: ['minCapacity', 'maxCapacity'],
    iops: ['iops', 'storageType', 'allocatedStorage'],
    throughput: ['throughput', 'iops', 'storageType', 'allocatedStorage'],
    allocatedStorage: ['allocatedStorage', 'storageType'],
    maxAllocatedStorage: ['maxAllocatedStorage', 'allocatedStorage', 'storageAutoscaling'],
    restoreTime: [],
  });
}

export function hasErrors(errors: FormErrors): boolean {
  return Object.entries(errors).some(([key, value]) =>
    key === 'tags' ? Array.isArray(value) && value.some(Boolean) : Boolean(value),
  );
}

export function monitoringRequest(form: DatabaseForm): MonitoringRequest {
  if (form.monitoringMode === 'advanced') {
    return {
      databaseInsightsMode: 'advanced',
      performanceInsights: true,
      performanceInsightsRetentionPeriod: ADVANCED_RETENTION_DAYS,
      performanceInsightsKmsKeyId: form.piKmsKeyId || undefined,
    };
  }
  return {
    databaseInsightsMode: 'standard',
    performanceInsights: form.performanceInsights,
    performanceInsightsRetentionPeriod: form.performanceInsights ? form.piRetention : undefined,
    performanceInsightsKmsKeyId:
      form.performanceInsights && form.piKmsKeyId ? form.piKmsKeyId : undefined,
  };
}

function optional(value: string): string | undefined {
  return value === '' ? undefined : value;
}

function toTags(tags: TagDraft[]) {
  return tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));
}

/** The log types the chosen version exports; older choices drop out on a version change. */
export function exportableLogExports(form: DatabaseForm, version: EngineVersion | undefined) {
  const exportable = version?.exportableLogTypes ?? [];
  return form.logExports.filter((logType) => exportable.includes(logType));
}

/** Storage members for a new instance (create, replica, restores). */
export function storageRequest(
  form: DatabaseForm,
  limits: StorageLimits | null,
): Pick<
  InstanceSettingsRequest,
  'storageType' | 'allocatedStorage' | 'iops' | 'storageThroughput' | 'maxAllocatedStorage'
> {
  return {
    storageType: form.storageType,
    allocatedStorage: Number(form.allocatedStorage),
    iops: showsIops(form, limits) ? Number(form.iops) : undefined,
    storageThroughput: showsThroughput(form, limits) ? Number(form.throughput) : undefined,
    maxAllocatedStorage: form.storageAutoscaling ? Number(form.maxAllocatedStorage) : undefined,
  };
}

/** The connectivity members every new instance shares. */
export function connectivityRequest(
  form: DatabaseForm,
): Pick<
  InstanceSettingsRequest,
  'subnetGroupName' | 'publiclyAccessible' | 'vpcSecurityGroupIds' | 'port' | 'availabilityZone'
> {
  return {
    subnetGroupName: optional(form.subnetGroupName),
    publiclyAccessible: form.publiclyAccessible,
    vpcSecurityGroupIds: form.securityGroupIds.length > 0 ? form.securityGroupIds : undefined,
    port: Number(form.port),
    availabilityZone:
      form.deployment === 'single-az' ? (form.availabilityZone ?? undefined) : undefined,
  };
}

function credentialsRequest(form: DatabaseForm, password: string | undefined) {
  const managed = form.credentials === 'secrets-manager';
  return {
    masterUsername: form.masterUsername,
    manageMasterPassword: managed,
    masterUserSecretKmsKeyId: managed ? optional(form.secretKmsKeyId) : undefined,
    masterPassword: managed ? undefined : password,
  };
}

function backupRequest(form: DatabaseForm) {
  return {
    backupRetentionPeriod: form.backupEnabled ? form.backupRetention : 0,
    preferredBackupWindow: form.backupEnabled ? toBackupWindow(form.backupWindow) : undefined,
  };
}

export function toCreateInstanceRequest(
  form: DatabaseForm,
  version: EngineVersion | undefined,
  limits: StorageLimits | null,
  password: string | undefined,
): CreateInstanceRequest {
  return {
    id: form.identifier.trim(),
    engine: form.engine,
    engineVersion: optional(form.engineVersion),
    instanceClass: form.instanceClass,
    multiAZ: form.deployment === 'multi-az-instance',
    ...storageRequest(form, limits),
    ...connectivityRequest(form),
    ...credentialsRequest(form, password),
    ...backupRequest(form),
    caCertificateIdentifier: optional(form.caCertificate),
    iamDatabaseAuthentication: form.iamAuthentication,
    databaseName: optional(form.databaseName),
    parameterGroupName: optional(form.parameterGroupName),
    optionGroupName: optional(form.optionGroupName),
    copyTagsToSnapshot: form.copyTagsToSnapshot,
    storageEncrypted: form.encryptionEnabled,
    kmsKeyId: form.encryptionEnabled ? optional(form.kmsKeyId) : undefined,
    logExports: exportableLogExports(form, version),
    autoMinorVersionUpgrade: form.autoMinorVersionUpgrade,
    preferredMaintenanceWindow: toMaintenanceWindow(form.maintenanceWindow),
    deletionProtection: form.deletionProtection,
    monitoring: monitoringRequest(form),
    tags: toTags(form.tags),
  };
}

export function serverlessScaling(form: DatabaseForm): ServerlessV2Scaling | undefined {
  if (form.scalability !== 'serverless') return undefined;
  return { minCapacity: Number(form.minCapacity), maxCapacity: Number(form.maxCapacity) };
}

export function writerRequest(form: DatabaseForm): ClusterInstanceRequest {
  return {
    instanceClass: form.scalability === 'serverless' ? 'db.serverless' : form.instanceClass,
    availabilityZone: form.availabilityZone ?? undefined,
    publiclyAccessible: form.publiclyAccessible,
    parameterGroupName: optional(form.parameterGroupName),
    promotionTier: form.failoverPriority === '' ? undefined : Number(form.failoverPriority),
    caCertificateIdentifier: optional(form.caCertificate),
    autoMinorVersionUpgrade: form.autoMinorVersionUpgrade,
  };
}

/** AWS owned keys (SSE-RDS) leave StorageEncrypted off; the data is still encrypted at rest. */
function auroraEncryptionRequest(form: DatabaseForm) {
  if (form.auroraEncryption === 'aws-owned') return { storageEncrypted: false };
  return {
    storageEncrypted: true,
    kmsKeyId: form.auroraEncryption === 'customer-managed' ? optional(form.kmsKeyId) : undefined,
  };
}

export function toCreateClusterRequest(
  form: DatabaseForm,
  version: EngineVersion | undefined,
  password: string | undefined,
): CreateClusterRequest {
  return {
    id: form.identifier.trim(),
    engine: form.engine === 'aurora-mysql' ? 'aurora-mysql' : 'aurora-postgresql',
    engineVersion: optional(form.engineVersion),
    ...credentialsRequest(form, password),
    storageType: form.auroraStorageType,
    serverlessV2Scaling: serverlessScaling(form),
    writer: writerRequest(form),
    createReplica: form.createAuroraReplica,
    subnetGroupName: optional(form.subnetGroupName),
    vpcSecurityGroupIds: form.securityGroupIds.length > 0 ? form.securityGroupIds : undefined,
    port: Number(form.port),
    enableHttpEndpoint: form.enableDataApi,
    iamDatabaseAuthentication: form.iamAuthentication,
    databaseName: optional(form.databaseName),
    clusterParameterGroupName: optional(form.clusterParameterGroupName),
    ...backupRequest(form),
    copyTagsToSnapshot: form.copyTagsToSnapshot,
    ...auroraEncryptionRequest(form),
    logExports: exportableLogExports(form, version),
    preferredMaintenanceWindow: toMaintenanceWindow(form.maintenanceWindow),
    deletionProtection: form.deletionProtection,
    monitoring: monitoringRequest(form),
    tags: toTags(form.tags),
  };
}

function monitoringFromResource(
  resource: Pick<
    DbInstance,
    'performanceInsightsEnabled' | 'performanceInsightsRetentionPeriod' | 'databaseInsightsMode'
  >,
): Pick<DatabaseForm, 'monitoringMode' | 'performanceInsights' | 'piRetention'> {
  return {
    monitoringMode: resource.databaseInsightsMode === 'advanced' ? 'advanced' : 'standard',
    performanceInsights: resource.performanceInsightsEnabled,
    piRetention: resource.performanceInsightsRetentionPeriod ?? DEFAULT_RETENTION_DAYS,
  };
}

/** The form of an existing instance, for Modify and as the base of a replica or restore. */
export function formFromInstance(instance: DbInstance): DatabaseForm {
  const engine = instance.engine as ServedEngine;
  const base = initialCreateForm(engine);
  const autoscaling =
    instance.maxAllocatedStorage !== null &&
    instance.maxAllocatedStorage > (instance.allocatedStorage ?? 0);
  return {
    ...base,
    engine,
    engineVersion: instance.engineVersion,
    identifier: instance.id,
    masterUsername: instance.masterUsername ?? base.masterUsername,
    credentials: instance.masterUserSecret ? 'secrets-manager' : 'self-managed',
    deployment: instance.multiAZ ? 'multi-az-instance' : 'single-az',
    iamAuthentication: instance.iamDatabaseAuthenticationEnabled,
    classFilter: classFilterOf(instance.instanceClass, engine),
    instanceClass: instance.instanceClass,
    storageType: instance.storageType ?? 'gp3',
    allocatedStorage: String(instance.allocatedStorage ?? ''),
    iops: instance.iops === null ? '' : String(instance.iops),
    throughput: instance.storageThroughput ? String(instance.storageThroughput) : '',
    storageAutoscaling: autoscaling,
    maxAllocatedStorage: autoscaling
      ? String(instance.maxAllocatedStorage)
      : base.maxAllocatedStorage,
    vpcId: instance.vpcId,
    subnetGroupName: instance.subnetGroup?.name ?? '',
    publiclyAccessible: instance.publiclyAccessible,
    securityGroupIds: instance.securityGroups.map((group) => group.id),
    availabilityZone: instance.availabilityZone,
    caCertificate: instance.caCertificateIdentifier ?? '',
    // The emulator reports no requested port for an instance (DbInstancePort is 0)
    port: String(defaultPort(engine)),
    ...monitoringFromResource(instance),
    logExports: instance.enabledCloudwatchLogsExports,
    databaseName: instance.databaseName ?? '',
    parameterGroupName: instance.parameterGroups[0]?.name ?? '',
    optionGroupName: instance.optionGroups[0]?.name ?? '',
    failoverPriority: instance.promotionTier === null ? '' : String(instance.promotionTier),
    backupEnabled: instance.backupRetentionPeriod > 0,
    backupRetention: instance.backupRetentionPeriod || DEFAULT_RETENTION_DAYS_BACKUP,
    backupWindow: parseBackupWindow(instance.preferredBackupWindow),
    copyTagsToSnapshot: instance.copyTagsToSnapshot,
    encryptionEnabled: instance.storageEncrypted,
    kmsKeyId: instance.kmsKeyId ?? '',
    autoMinorVersionUpgrade: instance.autoMinorVersionUpgrade,
    maintenanceWindow: parseMaintenanceWindow(instance.preferredMaintenanceWindow),
    deletionProtection: instance.deletionProtection,
    tags: [],
  };
}

export function formFromCluster(cluster: DbCluster, writer: DbInstance | undefined): DatabaseForm {
  const engine = cluster.engine as ServedEngine;
  const base = initialCreateForm(engine);
  const serverless =
    writer?.instanceClass === 'db.serverless' || (!writer && cluster.serverlessV2Scaling !== null);
  return {
    ...base,
    engine,
    engineVersion: cluster.engineVersion,
    identifier: cluster.id,
    masterUsername: cluster.masterUsername ?? base.masterUsername,
    credentials: cluster.masterUserSecret ? 'secrets-manager' : 'self-managed',
    createAuroraReplica: false,
    scalability: serverless ? 'serverless' : 'provisioned',
    minCapacity: String(cluster.serverlessV2Scaling?.minCapacity ?? base.minCapacity),
    maxCapacity: String(cluster.serverlessV2Scaling?.maxCapacity ?? base.maxCapacity),
    classFilter: classFilterOf(writer?.instanceClass ?? '', engine),
    instanceClass: writer && writer.instanceClass !== 'db.serverless' ? writer.instanceClass : '',
    auroraStorageType: cluster.storageType === 'aurora-iopt1' ? 'aurora-iopt1' : 'aurora',
    vpcId: writer?.vpcId ?? null,
    subnetGroupName: cluster.subnetGroupName ?? '',
    publiclyAccessible: writer?.publiclyAccessible ?? false,
    securityGroupIds: cluster.securityGroups.map((group) => group.id),
    availabilityZone: null,
    caCertificate: writer?.caCertificateIdentifier ?? '',
    enableDataApi: cluster.httpEndpointEnabled,
    port: String(defaultPort(engine)),
    iamAuthentication: cluster.iamDatabaseAuthenticationEnabled,
    // Aurora keeps Performance Insights on its instances; a cluster's own fields may be empty
    ...monitoringFromResource({
      performanceInsightsEnabled:
        cluster.performanceInsightsEnabled || (writer?.performanceInsightsEnabled ?? false),
      performanceInsightsRetentionPeriod:
        cluster.performanceInsightsRetentionPeriod ??
        writer?.performanceInsightsRetentionPeriod ??
        null,
      databaseInsightsMode: cluster.databaseInsightsMode ?? writer?.databaseInsightsMode ?? null,
    }),
    logExports: cluster.enabledCloudwatchLogsExports,
    databaseName: cluster.databaseName ?? '',
    clusterParameterGroupName: cluster.parameterGroupName ?? '',
    parameterGroupName: writer?.parameterGroups[0]?.name ?? '',
    backupEnabled: true,
    backupRetention: cluster.backupRetentionPeriod || DEFAULT_RETENTION_DAYS_BACKUP,
    backupWindow: parseBackupWindow(cluster.preferredBackupWindow),
    copyTagsToSnapshot: cluster.copyTagsToSnapshot,
    auroraEncryption: cluster.storageEncrypted ? 'aws-managed' : 'aws-owned',
    kmsKeyId: cluster.kmsKeyId ?? '',
    maintenanceWindow: parseMaintenanceWindow(cluster.preferredMaintenanceWindow),
    deletionProtection: cluster.deletionProtection,
    tags: [],
  };
}

/** Aurora lists the Optimized Reads classes apart; RDS counts them as memory optimized. */
export function classFilterOf(instanceClass: string, engine: string): ClassFilter {
  if (isAuroraEngine(engine) && /^db\.r\d+[a-z]*d\./.test(instanceClass)) {
    return 'optimized-reads';
  }
  if (instanceClass.startsWith('db.m')) return 'standard';
  if (instanceClass.startsWith('db.c')) return 'compute';
  if (instanceClass.startsWith('db.t')) return 'burstable';
  return 'memory';
}
