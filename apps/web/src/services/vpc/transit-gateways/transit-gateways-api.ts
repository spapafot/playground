import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { ListEdit } from '../components/list-edit';
import { createResourceApi } from '../resource-api';

export type TransitGatewayOption =
  | 'dnsSupport'
  | 'securityGroupReferencing'
  | 'vpnEcmpSupport'
  | 'defaultRouteTableAssociation'
  | 'defaultRouteTablePropagation';
export type TransitGatewayOptions = Record<TransitGatewayOption, boolean>;

/** Mirrors TransitGatewaySummary of /api/vpc/transit-gateways. */
export interface TransitGatewaySummary extends TransitGatewayOptions {
  transitGatewayId: string;
  arn: string | null;
  name: string | null;
  state: string | null;
  description: string | null;
  ownerId: string | null;
  amazonSideAsn: number | null;
  associationDefaultRouteTableId: string | null;
  propagationDefaultRouteTableId: string | null;
  cidrBlocks: string[];
  /** "enabled", "disabled", "enabling" or "disabling". */
  encryptionState: string | null;
  creationTime: string | null;
  tags: Ec2Tag[];
}

/** The request without the name and the tags. */
export interface TransitGatewaySettings extends TransitGatewayOptions {
  description: string;
  /** Amazon's default ASN when it is left out. */
  amazonSideAsn?: number;
  cidrBlocks: string[];
}

export interface CreateTransitGatewayInput extends TransitGatewaySettings {
  name?: string;
  tags: Ec2Tag[];
}

export interface UpdateTransitGatewayInput extends Omit<TransitGatewaySettings, 'cidrBlocks'> {
  cidrBlocks: ListEdit;
  amazonSideAsn: number;
  encryptionSupport: boolean;
  associationDefaultRouteTableId?: string;
  propagationDefaultRouteTableId?: string;
}

const resourceApi = createResourceApi<TransitGatewaySummary, CreateTransitGatewayInput>({
  segment: 'transit-gateways',
  singular: 'transitGateway',
  plural: 'transitGateways',
});

export const transitGatewaysApi = {
  ...resourceApi,
  update: (id: string, input: UpdateTransitGatewayInput): Promise<void> =>
    request<void>(resourceApi.pathOf(id), { method: 'PUT', body: input }),
};
