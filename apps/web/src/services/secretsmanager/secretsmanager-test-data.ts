import { secretApiPath } from './secretsmanager-paths';
import type {
  Database,
  EncryptionKey,
  LambdaFunctionOption,
  RotationSettings,
  SecretDetail,
  SecretSummary,
} from './secretsmanager-types';

const ACCOUNT = '000000000000';

/** The full mockApi path of one secret, for example "/api/secretsmanager/secrets/app%2Fdb/value". */
export function secretApiUrl(name: string, suffix = ''): string {
  return `/api${secretApiPath(name, suffix)}`;
}

export const SECRETS_LIST_URL = '/api/secretsmanager/secrets';
export const SECRETS_LIST_WITH_DELETED_URL =
  '/api/secretsmanager/secrets?includePlannedDeletion=true';
export const ENCRYPTION_KEYS_URL = '/api/secretsmanager/encryption-keys';
export const POLICY_VALIDATE_URL = '/api/secretsmanager/policy/validate';
export const LAMBDA_FUNCTIONS_URL = '/api/lambda/functions';

export function databasesUrl(type: 'rds' | 'docdb'): string {
  return `/api/secretsmanager/databases?type=${type}`;
}

export function secretArn(name: string): string {
  return `arn:aws:secretsmanager:us-east-1:${ACCOUNT}:secret:${name}-AbCdEf`;
}

export function createSecretSummary(
  name: string,
  overrides: Partial<SecretSummary> = {},
): SecretSummary {
  return {
    arn: secretArn(name),
    name,
    description: '',
    createdDate: '2026-11-21T08:47:08.427Z',
    lastAccessedDate: null,
    lastChangedDate: '2026-11-21T08:47:08.427Z',
    deletedDate: null,
    owningService: null,
    primaryRegion: null,
    rotationEnabled: false,
    tags: {},
    ...overrides,
  };
}

export function createSecretDetail(
  name: string,
  overrides: Partial<SecretDetail> = {},
): SecretDetail {
  return {
    ...createSecretSummary(name),
    kmsKeyId: null,
    type: null,
    rotation: {
      enabled: false,
      lambdaArn: null,
      automaticallyAfterDays: null,
      scheduleExpression: null,
      duration: null,
      lastRotatedDate: null,
      nextRotationDate: null,
    },
    replicas: [],
    versionStages: { 'v1-current': ['AWSCURRENT'] },
    ...overrides,
  };
}

/** What the rotation form reads. Without a strategy, the secret is not one of a database. */
export function createRotationSettings(
  { rotation }: SecretDetail,
  adminSecretArn?: string | null,
): RotationSettings {
  return {
    ...rotation,
    strategy: adminSecretArn === undefined ? null : { adminSecretArn, versionId: 'v1-current' },
    strategyError: null,
  };
}

/** An RDS master user secret as the emulator makes it (owning service rds, reserved tags). */
export function createRdsManagedSecret(overrides: Partial<SecretDetail> = {}): SecretDetail {
  const name = 'rds!db-11111111-2222-3333-4444-555555555555';
  return createSecretDetail(name, {
    owningService: 'rds',
    rotationEnabled: true,
    tags: {
      'aws:rds:primaryDBInstanceArn': `arn:aws:rds:us-east-1:${ACCOUNT}:db:lc-sm-db`,
      'aws:secretsmanager:owningService': 'rds',
    },
    rotation: {
      enabled: true,
      lambdaArn: null,
      automaticallyAfterDays: 7,
      scheduleExpression: null,
      duration: null,
      lastRotatedDate: '2026-11-21T08:47:14.506Z',
      nextRotationDate: '2026-11-28T08:47:14.506Z',
    },
    ...overrides,
  });
}

export const CUSTOMER_KEY_ARN = `arn:aws:kms:us-east-1:${ACCOUNT}:key/0deb5478-348d-414d-872f-ec813e02f0c4`;

export const encryptionKeys: EncryptionKey[] = [
  {
    keyId: null,
    alias: 'aws/secretsmanager',
    keyArn: `arn:aws:kms:us-east-1:${ACCOUNT}:alias/aws/secretsmanager`,
    isDefault: true,
  },
  { keyId: CUSTOMER_KEY_ARN, alias: 'lc-app', keyArn: CUSTOMER_KEY_ARN, isDefault: false },
];

export const ROTATION_FUNCTION: LambdaFunctionOption = {
  functionName: 'lc-sm-rotate',
  functionArn: `arn:aws:lambda:us-east-1:${ACCOUNT}:function:lc-sm-rotate`,
};

export function createDatabase(identifier: string, overrides: Partial<Database> = {}): Database {
  return {
    identifier,
    engine: 'postgres',
    status: 'available',
    createdDate: '2026-11-21T08:58:39.255Z',
    host: '127.0.0.1',
    port: 9304,
    dbName: null,
    ...overrides,
  };
}
