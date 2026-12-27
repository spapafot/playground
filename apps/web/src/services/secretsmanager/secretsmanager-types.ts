// The API's DTOs (apps/api/src/services/secretsmanager). Dates are ISO 8601 strings.

export interface SecretSummary {
  arn: string;
  name: string;
  description: string;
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

export interface SecretRotation {
  enabled: boolean;
  lambdaArn: string | null;
  automaticallyAfterDays: number | null;
  scheduleExpression: string | null;
  /** For example "3h". */
  duration: string | null;
  lastRotatedDate: string | null;
  nextRotationDate: string | null;
}

/** Who changes the password of a database secret. It is a part of the secret's value. */
export interface StoredRotationStrategy {
  /** The secret that performs the rotation with alternating users, null for a single user. */
  adminSecretArn: string | null;
  /** The version of the value that holds it. */
  versionId: string | null;
}

/** What the rotation form edits. */
export interface RotationSettings extends SecretRotation {
  /** Null when the secret has no value of a database. */
  strategy: StoredRotationStrategy | null;
  /** Why the value could not be read, for example because its key is disabled. */
  strategyError: string | null;
}

export type ReplicaStatus = 'InSync' | 'InProgress' | 'Failed';

export interface SecretReplica {
  region: string;
  kmsKeyId: string | null;
  status: ReplicaStatus | null;
  statusMessage: string | null;
  lastAccessedDate: string | null;
}

export interface SecretDetail extends SecretSummary {
  /** Null for the AWS managed key aws/secretsmanager. */
  kmsKeyId: string | null;
  type: string | null;
  rotation: SecretRotation;
  replicas: SecretReplica[];
  versionStages: Record<string, string[]>;
}

export interface SecretValue {
  versionId: string | null;
  versionStages: string[];
  /** Null for a binary secret or a secret without a value. */
  secretString: string | null;
  isBinary: boolean;
  createdDate: string | null;
}

export interface SecretVersion {
  versionId: string;
  /** Empty for a deprecated version. */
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
  /** Omitted for aws/secretsmanager. */
  kmsKeyId?: string;
}

export interface CreateSecretInput {
  name: string;
  description?: string;
  kmsKeyId?: string;
  secretString: string;
  tags?: Record<string, string>;
  replicaRegions?: ReplicaRegionInput[];
}

export interface UpdateSecretInput {
  description?: string;
  kmsKeyId?: string;
}

export interface RotationRulesInput {
  automaticallyAfterDays?: number;
  scheduleExpression?: string;
  duration?: string;
}

export interface RotationInput {
  /** Without it, the function stays. */
  lambdaArn?: string;
  /** All the rules, as they are replaced together. Without them, they stay. */
  rules?: RotationRulesInput;
  rotateImmediately: boolean;
  /** What the form was opened with. */
  loaded?: Pick<
    SecretRotation,
    'enabled' | 'lambdaArn' | 'automaticallyAfterDays' | 'scheduleExpression' | 'duration'
  >;
  /** Without it, the strategy stays. A change makes a new version of the secret's value. */
  strategy?: {
    adminSecretArn: string | null;
    loaded: Pick<StoredRotationStrategy, 'versionId'>;
  };
}

export interface SecretValueInput {
  secretString: string;
  /** The version that the new value was made from, never the old value itself. */
  loaded: { versionId: string | null };
}

export interface PolicyInput {
  policy: string;
  /** The policy that the editor was opened with, null for none. */
  loaded?: string | null;
}

export interface PolicyValidation {
  valid: boolean;
  errors: Array<{ check: string; message: string }>;
}

export interface EncryptionKey {
  /** The KmsKeyId to send; null for the default key, which is sent as nothing. */
  keyId: string | null;
  /** "aws/secretsmanager", a customer alias without "alias/", or null for a key with none. */
  alias: string | null;
  keyArn: string | null;
  isDefault: boolean;
}

export type DatabaseType = 'rds' | 'docdb';

export interface Database {
  identifier: string;
  engine: string;
  status: string;
  createdDate: string | null;
  /** The host a client on this machine dials (the emulator's host for its listeners). */
  host: string | null;
  port: number | null;
  dbName: string | null;
}

export interface LambdaFunctionOption {
  functionName: string;
  functionArn: string;
}
