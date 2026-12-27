import type { mockApi } from '../../../test/test-utils';
import {
  createRotationSettings,
  ENCRYPTION_KEYS_URL,
  encryptionKeys,
  LAMBDA_FUNCTIONS_URL,
  ROTATION_FUNCTION,
  SECRETS_LIST_URL,
  SECRETS_LIST_WITH_DELETED_URL,
  secretApiUrl,
} from '../secretsmanager-test-data';
import type { SecretDetail, SecretValue, SecretVersion } from '../secretsmanager-types';

type MockRoutes = Parameters<typeof mockApi>[0];

/** A name with "/" and "+", so every request shows that the name is encoded. */
export const SECRET_NAME = 'app/db+main';
export const SECRET_STRING = JSON.stringify({ username: 'admin', password: 'old-password' });

export function createSecretValue(overrides: Partial<SecretValue> = {}): SecretValue {
  return {
    versionId: 'v1-current',
    versionStages: ['AWSCURRENT'],
    secretString: SECRET_STRING,
    isBinary: false,
    createdDate: '2026-11-21T08:47:08.427Z',
    ...overrides,
  };
}

export function createSecretVersion(
  versionId: string,
  overrides: Partial<SecretVersion> = {},
): SecretVersion {
  return {
    versionId,
    stages: ['AWSCURRENT'],
    createdDate: '2026-11-21T08:47:08.427Z',
    lastAccessedDate: null,
    ...overrides,
  };
}

/** Everything the secret page reads on load, plus the list it returns to after a deletion. */
export function secretPageRoutes(secret: SecretDetail, extra: MockRoutes = {}): MockRoutes {
  return {
    [secretApiUrl(secret.name)]: { body: { secret } },
    [secretApiUrl(secret.name, '/policy')]: { body: { policy: null } },
    [secretApiUrl(secret.name, '/rotation')]: {
      body: { rotation: createRotationSettings(secret) },
    },
    [secretApiUrl(secret.name, '/versions')]: {
      body: { versions: [createSecretVersion('v1-current')] },
    },
    [ENCRYPTION_KEYS_URL]: { body: { keys: encryptionKeys } },
    [LAMBDA_FUNCTIONS_URL]: { body: { functions: [ROTATION_FUNCTION] } },
    [SECRETS_LIST_URL]: { body: { secrets: [] } },
    [SECRETS_LIST_WITH_DELETED_URL]: { body: { secrets: [] } },
    ...extra,
  };
}
