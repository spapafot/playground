import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** The targets Edit routes offers, in the target type select's order. */
export type EditableTargetType =
  | 'egress-only-internet-gateway'
  | 'gateway-load-balancer-endpoint'
  | 'instance'
  | 'internet-gateway'
  | 'nat-gateway'
  | 'network-interface'
  | 'peering-connection'
  | 'transit-gateway'
  | 'virtual-private-gateway';

/** "gateway-endpoint" routes belong to a gateway VPC endpoint (pl- to vpce-). */
export type RouteTargetType = 'local' | EditableTargetType | 'gateway-endpoint' | 'other';

/** Mirrors RouteSummary of /api/vpc/route-tables. */
export interface RouteSummary {
  /** An IPv4 or IPv6 CIDR block, or a prefix list ID. */
  destination: string;
  destinationType: 'ipv4' | 'ipv6' | 'prefix-list';
  /** "local" for the local route. */
  targetId: string | null;
  targetType: RouteTargetType;
  /** "active" or "blackhole". */
  state: string | null;
  /** "CreateRouteTable", "CreateRoute" or "EnableVgwRoutePropagation". */
  origin: string | null;
  propagated: boolean;
}

export interface SubnetAssociation {
  subnetId: string;
  associationId: string;
}

/** An internet or virtual private gateway that uses the table for the traffic it brings in. */
export interface EdgeAssociation {
  gatewayId: string;
  associationId: string;
  state: string | null;
}

export interface RouteTableSummary {
  routeTableId: string;
  name: string | null;
  vpcId: string | null;
  vpcName: string | null;
  main: boolean;
  mainAssociationId: string | null;
  subnetAssociations: SubnetAssociation[];
  edgeAssociations: EdgeAssociation[];
  /** The virtual private gateways that may add their routes to the table. */
  propagatingGatewayIds: string[];
  routes: RouteSummary[];
  ownerId: string | null;
  tags: Ec2Tag[];
}

export interface RouteTableSubnet {
  subnetId: string;
  name: string | null;
  cidrBlock: string | null;
}

export interface RouteTableDetail extends RouteTableSummary {
  explicitSubnets: RouteTableSubnet[];
  /** Main table only: the VPC's subnets without an explicit association. */
  implicitSubnets: RouteTableSubnet[];
}

export interface CreateRouteTableInput {
  vpcId: string;
  name?: string;
  tags: Ec2Tag[];
}

export interface RouteInput {
  destination: string;
  targetType: EditableTargetType;
  targetId: string;
}

/**
 * The edits below send the whole wanted list and the one that the page showed when it opened: the
 * API refuses the save when the list changed in between.
 */
export interface SaveRoutesInput {
  routes: RouteInput[];
  previousRoutes: RouteInput[];
}

export interface SaveGatewaysInput {
  gatewayIds: string[];
  previousGatewayIds: string[];
}

export interface RouteTargetOption {
  id: string;
  name: string | null;
  state: string | null;
}

export type RouteTargets = Record<EditableTargetType, RouteTargetOption[]>;
