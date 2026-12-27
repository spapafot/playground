import { request } from '../../api/client';
import { secretApiPath } from './secretsmanager-paths';
import type {
  CreatedSecret,
  CreateSecretInput,
  Database,
  DatabaseType,
  EncryptionKey,
  LambdaFunctionOption,
  PolicyInput,
  PolicyValidation,
  ReplicaRegionInput,
  RotationInput,
  RotationSettings,
  SecretDetail,
  SecretSummary,
  SecretValue,
  SecretValueInput,
  SecretVersion,
  UpdateSecretInput,
} from './secretsmanager-types';

const API_ROOT = '/secretsmanager';

export const secretsManagerApi = {
  listSecrets: async (includePlannedDeletion: boolean): Promise<SecretSummary[]> =>
    (
      await request<{ secrets: SecretSummary[] }>(
        `${API_ROOT}/secrets${includePlannedDeletion ? '?includePlannedDeletion=true' : ''}`,
      )
    ).secrets,

  createSecret: async (input: CreateSecretInput): Promise<CreatedSecret> =>
    (
      await request<{ secret: CreatedSecret }>(`${API_ROOT}/secrets`, {
        method: 'POST',
        body: input,
      })
    ).secret,

  getSecret: async (name: string): Promise<SecretDetail> =>
    (await request<{ secret: SecretDetail }>(secretApiPath(name))).secret,

  updateSecret: (name: string, input: UpdateSecretInput): Promise<void> =>
    request<void>(secretApiPath(name), { method: 'PATCH', body: input }),

  /** Answers the date the secret will be deleted on. */
  scheduleDeletion: async (name: string, recoveryWindowInDays: number): Promise<string | null> =>
    (
      await request<{ deletion: { deletionDate: string | null } }>(
        secretApiPath(name, `?recoveryWindowInDays=${recoveryWindowInDays}`),
        { method: 'DELETE' },
      )
    ).deletion.deletionDate,

  restoreSecret: (name: string): Promise<void> =>
    request<void>(secretApiPath(name, '/restore'), { method: 'POST' }),

  getSecretValue: async (name: string): Promise<SecretValue> =>
    (await request<{ value: SecretValue }>(secretApiPath(name, '/value'))).value,

  putSecretValue: (name: string, input: SecretValueInput): Promise<void> =>
    request<void>(secretApiPath(name, '/value'), { method: 'PUT', body: input }),

  listVersions: async (name: string): Promise<SecretVersion[]> =>
    (await request<{ versions: SecretVersion[] }>(secretApiPath(name, '/versions'))).versions,

  getPolicy: async (name: string): Promise<string | null> =>
    (await request<{ policy: string | null }>(secretApiPath(name, '/policy'))).policy,

  putPolicy: (name: string, input: PolicyInput): Promise<void> =>
    request<void>(secretApiPath(name, '/policy'), { method: 'PUT', body: input }),

  deletePolicy: (name: string): Promise<void> =>
    request<void>(secretApiPath(name, '/policy'), { method: 'DELETE' }),

  /** Without a secret name, checks the policy for a secret that is not stored yet. */
  validatePolicy: async (policy: string, secretName?: string): Promise<PolicyValidation> =>
    (
      await request<{ validation: PolicyValidation }>(`${API_ROOT}/policy/validate`, {
        method: 'POST',
        body: secretName ? { policy, secretId: secretName } : { policy },
      })
    ).validation,

  getRotationSettings: async (name: string): Promise<RotationSettings> =>
    (await request<{ rotation: RotationSettings }>(secretApiPath(name, '/rotation'))).rotation,

  configureRotation: (name: string, input: RotationInput): Promise<void> =>
    request<void>(secretApiPath(name, '/rotation'), { method: 'PUT', body: input }),

  cancelRotation: (name: string): Promise<void> =>
    request<void>(secretApiPath(name, '/rotation'), { method: 'DELETE' }),

  rotateImmediately: (name: string): Promise<void> =>
    request<void>(secretApiPath(name, '/rotate'), { method: 'POST' }),

  addReplicas: (name: string, regions: ReplicaRegionInput[]): Promise<void> =>
    request<void>(secretApiPath(name, '/replicas'), { method: 'POST', body: { regions } }),

  removeReplicas: (name: string, regions: string[]): Promise<void> =>
    request<void>(secretApiPath(name, '/replicas/remove'), { method: 'POST', body: { regions } }),

  /** Saves the difference between the two; reserved aws: tags stay as they are. */
  setTags: (
    name: string,
    input: { tags: Record<string, string>; loaded: Record<string, string> },
  ): Promise<void> => request<void>(secretApiPath(name, '/tags'), { method: 'PUT', body: input }),

  listEncryptionKeys: async (): Promise<EncryptionKey[]> =>
    (await request<{ keys: EncryptionKey[] }>(`${API_ROOT}/encryption-keys`)).keys,

  listDatabases: async (type: DatabaseType): Promise<Database[]> =>
    (await request<{ databases: Database[] }>(`${API_ROOT}/databases?type=${type}`)).databases,

  /** The rotation function picker reads the Lambda module's own list. */
  listLambdaFunctions: async (): Promise<LambdaFunctionOption[]> =>
    (await request<{ functions: LambdaFunctionOption[] }>('/lambda/functions')).functions.map(
      ({ functionName, functionArn }) => ({ functionName, functionArn }),
    ),
};
