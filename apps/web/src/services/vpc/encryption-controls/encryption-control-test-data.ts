import {
  ENCRYPTION_EXCLUSION_TYPES,
  type EncryptionControlDetail,
  type EncryptionExclusionType,
} from './encryption-controls-api';

export const CONTROLS_API = '/api/vpc/encryption-controls';
export const CONTROL_ID = 'vec-0aaa';

export function createEncryptionControl(
  overrides: Partial<EncryptionControlDetail> = {},
  excluded: readonly EncryptionExclusionType[] = [],
): EncryptionControlDetail {
  return {
    encryptionControlId: CONTROL_ID,
    name: 'app-encryption',
    vpcId: 'vpc-0aaa',
    mode: 'monitor',
    state: 'available',
    stateMessage: null,
    exclusions: ENCRYPTION_EXCLUSION_TYPES.map((type) => ({
      type,
      state: excluded.includes(type) ? 'enabled' : 'disabled',
    })),
    tags: [{ key: 'Name', value: 'app-encryption' }],
    ...overrides,
  };
}
