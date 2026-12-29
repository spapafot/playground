import type { ParameterDetail, ParameterFilter, ParameterVersion } from './ssm-types';

export const API_URL = '/api/ssm';
export const PARAMETERS_URL = `${API_URL}/parameters`;
export const DELETE_URL = `${PARAMETERS_URL}/delete`;
export const SETTINGS_URL = `${API_URL}/settings`;
export const KMS_KEYS_URL = '/api/kms/keys?manager=CUSTOMER';
export const USER_ARN = 'arn:aws:iam::000000000000:user/emulator';
export const DEFAULT_SETTINGS = { settings: { defaultTier: 'Standard', highThroughput: false } };

export function filteredUrl(filters: ParameterFilter[]): string {
  return `${PARAMETERS_URL}?filters=${encodeURIComponent(JSON.stringify(filters))}`;
}

/** The mockApi path of one parameter, for example "/api/ssm/parameters/%2Fapp%2Furl/tags". */
export function parameterUrl(name: string, suffix = ''): string {
  return `${PARAMETERS_URL}/${encodeURIComponent(name)}${suffix}`;
}

export function createParameter(
  name: string,
  overrides: Partial<ParameterDetail> = {},
): ParameterDetail {
  return {
    name,
    arn: `arn:aws:ssm:us-east-1:000000000000:parameter/${name.replace(/^\//, '')}`,
    type: 'String',
    tier: 'Standard',
    dataType: 'text',
    version: 1,
    description: '',
    keyId: null,
    allowedPattern: null,
    lastModifiedDate: '2026-01-02T10:00:00.000Z',
    lastModifiedUser: USER_ARN,
    policies: [],
    value: 'blue',
    ...overrides,
  };
}

export function createSecureParameter(name: string): ParameterDetail {
  return createParameter(name, { type: 'SecureString', keyId: 'alias/aws/ssm', value: null });
}

export function createVersion(version: number, labels: string[] = []): ParameterVersion {
  return {
    version,
    labels,
    tier: 'Standard',
    keyId: null,
    lastModifiedDate: '2026-01-02T10:00:00.000Z',
    lastModifiedUser: USER_ARN,
  };
}
