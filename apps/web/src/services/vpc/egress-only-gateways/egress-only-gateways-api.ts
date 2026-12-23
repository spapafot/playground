import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { createResourceApi } from '../resource-api';

/** Mirrors EgressOnlyGatewaySummary of /api/vpc/egress-only-internet-gateways. */
export interface EgressOnlyGatewaySummary {
  egressOnlyInternetGatewayId: string;
  name: string | null;
  state: string | null;
  vpcId: string | null;
  tags: Ec2Tag[];
}

export interface CreateEgressOnlyGatewayInput {
  name?: string;
  vpcId: string;
  tags: Ec2Tag[];
}

export const egressOnlyGatewaysApi = createResourceApi<
  EgressOnlyGatewaySummary,
  CreateEgressOnlyGatewayInput
>({
  segment: 'egress-only-internet-gateways',
  singular: 'egressOnlyInternetGateway',
  plural: 'egressOnlyInternetGateways',
});
