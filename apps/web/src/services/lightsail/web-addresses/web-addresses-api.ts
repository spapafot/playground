import { request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import type {
  AttachWebAddressInput,
  CreateWebAddressInput,
  DetachWebAddressInput,
  TransferWebAddressInput,
  WebAddressAvailability,
  WebAddressSummary,
} from './web-addresses-types';

const COLLECTION_PATH = '/lightsail/web-addresses';

const webAddressPath = (name: string, suffix = ''): string =>
  `${resourceApiPath('web-addresses', name)}${suffix}`;

export const webAddressesApi = {
  list: async (): Promise<WebAddressSummary[]> =>
    (await request<{ webAddresses: WebAddressSummary[] }>(COLLECTION_PATH)).webAddresses,

  checkAvailability: async (name: string): Promise<WebAddressAvailability> =>
    (await request<{ availability: WebAddressAvailability }>(webAddressPath(name, '/availability')))
      .availability,

  create: async (input: CreateWebAddressInput): Promise<WebAddressSummary> =>
    (
      await request<{ webAddress: WebAddressSummary }>(COLLECTION_PATH, {
        method: 'POST',
        body: input,
      })
    ).webAddress,

  delete: async (name: string): Promise<void> => {
    await request<void>(webAddressPath(name), { method: 'DELETE' });
  },

  attach: async ({ name, distributionName }: AttachWebAddressInput): Promise<void> => {
    await request<void>(webAddressPath(name, '/attach'), {
      method: 'POST',
      body: { distributionName },
    });
  },

  transfer: async ({ name, distributionName, loaded }: TransferWebAddressInput): Promise<void> => {
    await request<void>(webAddressPath(name, '/transfer'), {
      method: 'POST',
      body: { distributionName, loaded },
    });
  },

  detach: async ({ name, loaded }: DetachWebAddressInput): Promise<void> => {
    await request<void>(webAddressPath(name, '/detach'), { method: 'POST', body: { loaded } });
  },
};
