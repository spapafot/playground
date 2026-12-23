import { request } from '../../../api/client';
import type {
  AllocateAddressInput,
  AssociateAddressInput,
  ElasticIpSummary,
} from './elastic-ip-types';

const ELASTIC_IPS_API_PATH = '/ec2/elastic-ips';

function addressPath(allocationId: string): string {
  return `${ELASTIC_IPS_API_PATH}/${encodeURIComponent(allocationId)}`;
}

export const elasticIpsApi = {
  listAddresses: async (): Promise<ElasticIpSummary[]> =>
    (await request<{ addresses: ElasticIpSummary[] }>(ELASTIC_IPS_API_PATH)).addresses,

  getAddress: async (allocationId: string): Promise<ElasticIpSummary> =>
    (await request<{ address: ElasticIpSummary }>(addressPath(allocationId))).address,

  allocateAddress: async (
    input: AllocateAddressInput,
  ): Promise<{ allocationId: string; publicIp: string }> =>
    (
      await request<{ address: { allocationId: string; publicIp: string } }>(ELASTIC_IPS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).address,

  associateAddress: (allocationId: string, input: AssociateAddressInput) =>
    request<{ associationId: string }>(`${addressPath(allocationId)}/associate`, {
      method: 'POST',
      body: input,
    }),

  disassociateAddress: (allocationId: string, associationId: string): Promise<void> =>
    request<void>(`${addressPath(allocationId)}/disassociate`, {
      method: 'POST',
      body: { associationId },
    }),

  updateReverseDns: (allocationId: string, domainName: string | null): Promise<void> =>
    request<void>(`${addressPath(allocationId)}/reverse-dns`, {
      method: 'PUT',
      body: { domainName },
    }),

  enableTransfer: (allocationId: string, accountId: string): Promise<void> =>
    request<void>(`${addressPath(allocationId)}/transfer`, { method: 'PUT', body: { accountId } }),

  disableTransfer: (allocationId: string): Promise<void> =>
    request<void>(`${addressPath(allocationId)}/transfer`, { method: 'DELETE' }),

  releaseAddress: (allocationId: string): Promise<void> =>
    request<void>(addressPath(allocationId), { method: 'DELETE' }),
};
