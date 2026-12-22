import { request } from '../../../api/client';
import type {
  CidrReservation,
  CreateCidrReservationInput,
  CreateSubnetsInput,
  CreateSubnetsResult,
  SubnetIpv6CidrBlock,
  SubnetSettingsInput,
  SubnetSummary,
} from './subnet-types';

const SUBNETS_API_PATH = '/vpc/subnets';

function subnetPath(subnetId: string): string {
  return `${SUBNETS_API_PATH}/${encodeURIComponent(subnetId)}`;
}

export const subnetsApi = {
  listSubnets: async (vpcId?: string): Promise<SubnetSummary[]> => {
    const query = vpcId ? `?vpcId=${encodeURIComponent(vpcId)}` : '';
    return (await request<{ subnets: SubnetSummary[] }>(`${SUBNETS_API_PATH}${query}`)).subnets;
  },

  getSubnet: async (subnetId: string): Promise<SubnetSummary> =>
    (await request<{ subnet: SubnetSummary }>(subnetPath(subnetId))).subnet,

  /** Creates the subnets in order; `failure` names the one that stopped the run. */
  createSubnets: (input: CreateSubnetsInput): Promise<CreateSubnetsResult> =>
    request<CreateSubnetsResult>(SUBNETS_API_PATH, { method: 'POST', body: input }),

  updateSettings: (subnetId: string, settings: SubnetSettingsInput): Promise<void> =>
    request<void>(`${subnetPath(subnetId)}/settings`, { method: 'PATCH', body: settings }),

  setRouteTable: (subnetId: string, routeTableId: string): Promise<void> =>
    request<void>(`${subnetPath(subnetId)}/route-table`, {
      method: 'PUT',
      body: { routeTableId },
    }),

  addIpv6CidrBlock: async (subnetId: string, cidrBlock: string): Promise<SubnetIpv6CidrBlock> =>
    (
      await request<{ ipv6CidrBlock: SubnetIpv6CidrBlock }>(
        `${subnetPath(subnetId)}/ipv6-cidr-blocks`,
        { method: 'POST', body: { cidrBlock } },
      )
    ).ipv6CidrBlock,

  removeIpv6CidrBlock: (subnetId: string, associationId: string): Promise<void> =>
    request<void>(`${subnetPath(subnetId)}/ipv6-cidr-blocks/${encodeURIComponent(associationId)}`, {
      method: 'DELETE',
    }),

  listCidrReservations: async (subnetId: string): Promise<CidrReservation[]> =>
    (
      await request<{ cidrReservations: CidrReservation[] }>(
        `${subnetPath(subnetId)}/cidr-reservations`,
      )
    ).cidrReservations,

  createCidrReservation: async (
    subnetId: string,
    input: CreateCidrReservationInput,
  ): Promise<CidrReservation> =>
    (
      await request<{ cidrReservation: CidrReservation }>(
        `${subnetPath(subnetId)}/cidr-reservations`,
        { method: 'POST', body: input },
      )
    ).cidrReservation,

  deleteCidrReservation: (subnetId: string, reservationId: string): Promise<void> =>
    request<void>(
      `${subnetPath(subnetId)}/cidr-reservations/${encodeURIComponent(reservationId)}`,
      { method: 'DELETE' },
    ),

  deleteSubnet: (subnetId: string): Promise<void> =>
    request<void>(subnetPath(subnetId), { method: 'DELETE' }),
};
