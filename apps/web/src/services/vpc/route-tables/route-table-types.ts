import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** The targets Edit routes offers, in the target type select's order. */
export type EditableTargetType =
  'internet-gateway' | 'nat-gateway' | 'network-interface' | 'instance';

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

export interface RouteTableSummary {
  routeTableId: string;
  name: string | null;
  vpcId: string | null;
  vpcName: string | null;
  main: boolean;
  mainAssociationId: string | null;
  subnetAssociations: SubnetAssociation[];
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

export interface RouteTargetOption {
  id: string;
  name: string | null;
  state: string | null;
}

export interface RouteTargets {
  internetGateways: RouteTargetOption[];
  natGateways: RouteTargetOption[];
  networkInterfaces: RouteTargetOption[];
  instances: RouteTargetOption[];
}
