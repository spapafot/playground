import { request } from '../../../api/client';
import type {
  CreateNetworkInterfaceInput,
  DetachInput,
  InstanceOption,
  IpAddressChange,
  NetworkInterfaceChange,
  NetworkInterfaceSummary,
  PrefixAssignment,
} from './network-interface-types';

const NETWORK_INTERFACES_API_PATH = '/ec2/network-interfaces';

function interfacePath(networkInterfaceId: string): string {
  return `${NETWORK_INTERFACES_API_PATH}/${encodeURIComponent(networkInterfaceId)}`;
}

export const networkInterfacesApi = {
  listNetworkInterfaces: async (): Promise<NetworkInterfaceSummary[]> =>
    (await request<{ networkInterfaces: NetworkInterfaceSummary[] }>(NETWORK_INTERFACES_API_PATH))
      .networkInterfaces,

  getNetworkInterface: async (networkInterfaceId: string): Promise<NetworkInterfaceSummary> =>
    (
      await request<{ networkInterface: NetworkInterfaceSummary }>(
        interfacePath(networkInterfaceId),
      )
    ).networkInterface,

  /** Instances that are not terminated, for the attach and associate forms. */
  listInstanceOptions: async (): Promise<InstanceOption[]> =>
    (
      await request<{ instances: InstanceOption[] }>(
        `${NETWORK_INTERFACES_API_PATH}/instance-options`,
      )
    ).instances,

  createNetworkInterface: async (
    input: CreateNetworkInterfaceInput,
  ): Promise<{ networkInterfaceId: string }> =>
    (
      await request<{ networkInterface: { networkInterfaceId: string } }>(
        NETWORK_INTERFACES_API_PATH,
        { method: 'POST', body: input },
      )
    ).networkInterface,

  attachNetworkInterface: (networkInterfaceId: string, instanceId: string) =>
    request<{ attachmentId: string }>(`${interfacePath(networkInterfaceId)}/attach`, {
      method: 'POST',
      body: { instanceId },
    }),

  /** Ends the attachment that the page showed, not one that was made elsewhere since then. */
  detachNetworkInterface: (networkInterfaceId: string, input: DetachInput): Promise<void> =>
    request<void>(`${interfacePath(networkInterfaceId)}/detach`, { method: 'POST', body: input }),

  changeNetworkInterface: (
    networkInterfaceId: string,
    change: NetworkInterfaceChange,
  ): Promise<void> =>
    request<void>(interfacePath(networkInterfaceId), { method: 'PATCH', body: change }),

  changeIpAddresses: (networkInterfaceId: string, change: IpAddressChange): Promise<void> =>
    request<void>(`${interfacePath(networkInterfaceId)}/ip-addresses`, {
      method: 'PUT',
      body: change,
    }),

  assignIpv6Prefixes: (networkInterfaceId: string, assignment: PrefixAssignment): Promise<void> =>
    request<void>(`${interfacePath(networkInterfaceId)}/ipv6-prefixes`, {
      method: 'POST',
      body: assignment,
    }),

  deleteNetworkInterface: (networkInterfaceId: string): Promise<void> =>
    request<void>(interfacePath(networkInterfaceId), { method: 'DELETE' }),
};
