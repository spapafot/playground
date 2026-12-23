import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { ListEdit } from '../components/list-edit';
import { createResourceApi } from '../resource-api';

/** What Enforce mode can leave out, in the console's order. */
export const ENCRYPTION_EXCLUSION_TYPES = [
  'internet-gateway',
  'egress-only-internet-gateway',
  'nat-gateway',
  'virtual-private-gateway',
  'vpc-peering',
  'lambda',
  'vpc-lattice',
  'elastic-file-system',
  'global-accelerator',
  'api-gateway',
] as const;
export type EncryptionExclusionType = (typeof ENCRYPTION_EXCLUSION_TYPES)[number];
export type EncryptionMode = 'monitor' | 'enforce';

export interface EncryptionControlExclusion {
  type: EncryptionExclusionType;
  /** "enabled", "disabled" or, for a moment, "enabling" or "disabling". */
  state: string | null;
}

/** Mirrors EncryptionControlDetail of /api/vpc/encryption-controls. */
export interface EncryptionControlDetail {
  encryptionControlId: string;
  name: string | null;
  vpcId: string | null;
  mode: string | null;
  state: string | null;
  stateMessage: string | null;
  exclusions: EncryptionControlExclusion[];
  tags: Ec2Tag[];
}

export interface EncryptionBlockingResource {
  id: string;
  type: string | null;
  description: string | null;
}

export interface CreateEncryptionControlInput {
  name?: string;
  vpcId: string;
  tags: Ec2Tag[];
}

/**
 * Monitor mode keeps the exclusions the control has. The API refuses Enforce mode when the
 * exclusions are no longer the ones that the page showed.
 */
/** What to change. The API keeps the mode and every exclusion that is left out. */
export interface ModifyEncryptionControlInput {
  mode?: EncryptionMode;
  exclusions?: ListEdit;
}

const resourceApi = createResourceApi<EncryptionControlDetail, CreateEncryptionControlInput>({
  segment: 'encryption-controls',
  singular: 'encryptionControl',
  plural: 'encryptionControls',
});

export const encryptionControlsApi = {
  ...resourceApi,

  modify: (id: string, input: ModifyEncryptionControlInput): Promise<void> =>
    request<void>(resourceApi.pathOf(id), { method: 'PATCH', body: input }),

  listBlockingResources: async (id: string): Promise<EncryptionBlockingResource[]> => {
    const path = `${resourceApi.pathOf(id)}/blocking-resources`;
    return (await request<{ blockingResources: EncryptionBlockingResource[] }>(path))
      .blockingResources;
  },
};
