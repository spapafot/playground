import { request } from '../../../api/client';
import type {
  AddedCidrBlock,
  AddVpcCidrBlockInput,
  InternetGatewayOption,
  VpcDetail,
  VpcResourceMap,
  VpcSettingsInput,
  VpcSummary,
} from './vpcs-types';

const VPCS_API_PATH = '/vpc/vpcs';
const INTERNET_GATEWAYS_API_PATH = '/vpc/internet-gateways';

function vpcPath(vpcId: string): string {
  return `${VPCS_API_PATH}/${encodeURIComponent(vpcId)}`;
}

export const vpcsApi = {
  listVpcs: async (): Promise<VpcSummary[]> =>
    (await request<{ vpcs: VpcSummary[] }>(VPCS_API_PATH)).vpcs,

  createDefaultVpc: async (): Promise<VpcDetail> =>
    (await request<{ vpc: VpcDetail }>(`${VPCS_API_PATH}/default`, { method: 'POST' })).vpc,

  getVpc: async (vpcId: string): Promise<VpcDetail> =>
    (await request<{ vpc: VpcDetail }>(vpcPath(vpcId))).vpc,

  getResourceMap: async (vpcId: string): Promise<VpcResourceMap> =>
    (await request<{ resourceMap: VpcResourceMap }>(`${vpcPath(vpcId)}/resource-map`)).resourceMap,

  updateSettings: (vpcId: string, settings: VpcSettingsInput): Promise<void> =>
    request<void>(`${vpcPath(vpcId)}/settings`, { method: 'PATCH', body: settings }),

  addCidrBlock: async (vpcId: string, input: AddVpcCidrBlockInput): Promise<AddedCidrBlock> =>
    (
      await request<{ cidrBlock: AddedCidrBlock }>(`${vpcPath(vpcId)}/cidr-blocks`, {
        method: 'POST',
        body: input,
      })
    ).cidrBlock,

  removeCidrBlock: (vpcId: string, associationId: string): Promise<void> =>
    request<void>(`${vpcPath(vpcId)}/cidr-blocks/${encodeURIComponent(associationId)}`, {
      method: 'DELETE',
    }),

  deleteVpc: (vpcId: string): Promise<void> => request<void>(vpcPath(vpcId), { method: 'DELETE' }),

  /** The Internet gateways area's list; Attach internet gateway offers the detached ones. */
  listInternetGateways: async (): Promise<InternetGatewayOption[]> =>
    (await request<{ internetGateways: InternetGatewayOption[] }>(INTERNET_GATEWAYS_API_PATH))
      .internetGateways,

  attachInternetGateway: (internetGatewayId: string, vpcId: string): Promise<void> =>
    request<void>(
      `${INTERNET_GATEWAYS_API_PATH}/${encodeURIComponent(internetGatewayId)}/attachment`,
      { method: 'POST', body: { vpcId } },
    ),
};
