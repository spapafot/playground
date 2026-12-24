import type {
  TransitGatewayAttachmentDetail,
  TransitGatewayAttachmentSummary,
} from '../transit-gateway-attachments/attachments-api';
import type { TransitGatewayRouteTableDetail } from '../transit-gateway-route-tables/route-tables-api';
import type { TransitGatewaySummary } from './transit-gateways-api';

export const TRANSIT_GATEWAYS_API = '/api/vpc/transit-gateways';
export const ATTACHMENTS_API = '/api/vpc/transit-gateway-attachments';
export const ROUTE_TABLES_API = '/api/vpc/transit-gateway-route-tables';
export const TRANSIT_GATEWAY_ID = 'tgw-0aaa';
export const ATTACHMENT_ID = 'tgw-attach-0aaa';
export const ROUTE_TABLE_ID = 'tgw-rtb-0aaa';

export function transitGateway(
  overrides: Partial<TransitGatewaySummary> = {},
): TransitGatewaySummary {
  return {
    transitGatewayId: TRANSIT_GATEWAY_ID,
    arn: `arn:aws:ec2:us-east-1:000000000000:transit-gateway/${TRANSIT_GATEWAY_ID}`,
    name: 'hub',
    state: 'available',
    description: 'Main hub',
    ownerId: '000000000000',
    amazonSideAsn: 64512,
    dnsSupport: true,
    securityGroupReferencing: false,
    vpnEcmpSupport: true,
    defaultRouteTableAssociation: true,
    associationDefaultRouteTableId: ROUTE_TABLE_ID,
    defaultRouteTablePropagation: false,
    propagationDefaultRouteTableId: null,
    cidrBlocks: ['10.99.0.0/24'],
    encryptionState: 'disabled',
    creationTime: '2026-01-01T00:00:00.000Z',
    tags: [{ key: 'Name', value: 'hub' }],
    ...overrides,
  };
}

export function attachment(
  overrides: Partial<TransitGatewayAttachmentSummary> = {},
): TransitGatewayAttachmentSummary {
  return {
    attachmentId: ATTACHMENT_ID,
    name: 'app-link',
    state: 'available',
    transitGatewayId: TRANSIT_GATEWAY_ID,
    resourceType: 'vpc',
    resourceId: 'vpc-0app',
    associationRouteTableId: ROUTE_TABLE_ID,
    associationState: 'associated',
    creationTime: '2026-01-01T00:00:00.000Z',
    tags: [{ key: 'Name', value: 'app-link' }],
    ...overrides,
  };
}

export function attachmentDetail(
  overrides: Partial<TransitGatewayAttachmentDetail> = {},
): TransitGatewayAttachmentDetail {
  return {
    ...attachment(),
    vpcSettings: {
      subnetIds: ['subnet-0app'],
      dnsSupport: true,
      securityGroupReferencing: false,
      ipv6Support: false,
      applianceModeSupport: true,
    },
    ...overrides,
  };
}

export function routeTable(
  overrides: Partial<TransitGatewayRouteTableDetail> = {},
): TransitGatewayRouteTableDetail {
  return {
    routeTableId: ROUTE_TABLE_ID,
    name: null,
    transitGatewayId: TRANSIT_GATEWAY_ID,
    state: 'available',
    isDefaultAssociation: true,
    isDefaultPropagation: false,
    creationTime: '2026-01-01T00:00:00.000Z',
    tags: [],
    associations: [],
    propagations: [],
    prefixListReferences: [],
    routes: [],
    ...overrides,
  };
}
