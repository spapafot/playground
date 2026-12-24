import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { createResourceApi } from '../resource-api';

/** Mirrors CustomerGatewaySummary of /api/vpc/customer-gateways. */
export interface CustomerGatewaySummary {
  customerGatewayId: string;
  name: string | null;
  state: string | null;
  type: string | null;
  bgpAsn: string | null;
  ipAddress: string | null;
  certificateArn: string | null;
  deviceName: string | null;
  tags: Ec2Tag[];
}

/** The settings of a new gateway, also sent by Create VPN connection. */
export interface CustomerGatewaySettings {
  bgpAsn: number;
  ipAddress?: string;
  certificateArn?: string;
  deviceName?: string;
}

export interface CreateCustomerGatewayInput extends CustomerGatewaySettings {
  name?: string;
  tags: Ec2Tag[];
}

export const customerGatewaysApi = createResourceApi<
  CustomerGatewaySummary,
  CreateCustomerGatewayInput
>({
  segment: 'customer-gateways',
  singular: 'customerGateway',
  plural: 'customerGateways',
});
