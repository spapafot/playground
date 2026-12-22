import type { ResourceMapConnectionType } from '../vpcs/vpcs-types';

/**
 * What "VPC and more" creates, with the console's generated names, for the Preview. The API's
 * workflow (apps/api/src/services/vpc/vpc-workflows/workflow-plan.ts) creates the same set;
 * keep the two in step.
 */

export interface VpcAndMoreLayout {
  /** The "Name tag auto-generation" value, or null when auto-generation is off. */
  namePrefix: string | null;
  /** The zone names in use, one per AZ. */
  zones: readonly string[];
  publicSubnetCidrs: readonly string[];
  privateSubnetCidrs: readonly string[];
  natGateways: 'none' | 'zonal';
  vpcEndpoints: 'none' | 's3-gateway';
  ipv6: 'none' | 'amazon';
  egressOnlyInternetGateway: boolean;
}

export type SubnetKind = 'public' | 'private';

export interface PlannedSubnet {
  key: string;
  kind: SubnetKind;
  /** 1-based, as in "public1". */
  index: number;
  zone: string;
  cidrBlock: string;
  name: string | null;
  routeTableKey: string;
}

export interface PlannedRouteTable {
  key: string;
  kind: SubnetKind;
  name: string | null;
  /** The local routes, the default routes and the S3 endpoint's prefix list route. */
  routeCount: number;
  connectionKeys: string[];
}

export interface PlannedConnection {
  key: string;
  type: ResourceMapConnectionType;
  name: string | null;
}

export interface VpcAndMorePlan {
  vpcName: string | null;
  subnets: PlannedSubnet[];
  routeTables: PlannedRouteTable[];
  connections: PlannedConnection[];
}

const INTERNET_GATEWAY_KEY = 'igw';
const EGRESS_ONLY_GATEWAY_KEY = 'eigw';
const S3_ENDPOINT_KEY = 'vpce-s3';
const PUBLIC_ROUTE_TABLE_KEY = 'rtb-public';

function named(prefix: string | null, suffix: string): string | null {
  return prefix ? `${prefix}-${suffix}` : null;
}

function natKey(zone: string): string {
  return `nat-${zone}`;
}

/** Public subnet i sits in AZ i; private subnets go round the AZs, as the console places them. */
function plannedSubnets(layout: VpcAndMoreLayout): PlannedSubnet[] {
  const zoneAt = (position: number) => layout.zones[position % layout.zones.length] ?? '';
  const build = (kind: SubnetKind, cidrs: readonly string[]) =>
    cidrs.map((cidrBlock, position): PlannedSubnet => {
      const index = position + 1;
      const zone = zoneAt(position);
      return {
        key: `subnet-${kind}${index}`,
        kind,
        index,
        zone,
        cidrBlock,
        name: named(layout.namePrefix, `subnet-${kind}${index}-${zone}`),
        routeTableKey: kind === 'public' ? PUBLIC_ROUTE_TABLE_KEY : `rtb-private${index}`,
      };
    });
  return [
    ...build('public', layout.publicSubnetCidrs),
    ...build('private', layout.privateSubnetCidrs),
  ];
}

export function planVpcAndMore(layout: VpcAndMoreLayout): VpcAndMorePlan {
  const prefix = layout.namePrefix;
  const subnets = plannedSubnets(layout);
  const publicSubnets = subnets.filter((subnet) => subnet.kind === 'public');
  const privateSubnets = subnets.filter((subnet) => subnet.kind === 'private');
  const natZones = new Set(
    layout.natGateways === 'zonal' ? publicSubnets.map((subnet) => subnet.zone) : [],
  );
  const hasIpv6 = layout.ipv6 === 'amazon';
  const hasEgressOnlyGateway = layout.egressOnlyInternetGateway;
  // One local route per address family
  const localRouteCount = hasIpv6 ? 2 : 1;
  const hasEndpoint = layout.vpcEndpoints === 's3-gateway';
  // The endpoint serves the private route tables, or every route table when there are none
  const endpointOnPublic = hasEndpoint && privateSubnets.length === 0;

  const routeTables: PlannedRouteTable[] = [
    ...(publicSubnets.length > 0
      ? [
          {
            key: PUBLIC_ROUTE_TABLE_KEY,
            kind: 'public' as const,
            name: named(prefix, 'rtb-public'),
            connectionKeys: [INTERNET_GATEWAY_KEY, ...(endpointOnPublic ? [S3_ENDPOINT_KEY] : [])],
          },
        ]
      : []),
    ...privateSubnets.map((subnet) => ({
      key: subnet.routeTableKey,
      kind: 'private' as const,
      name: named(prefix, `rtb-private${subnet.index}-${subnet.zone}`),
      connectionKeys: [
        ...(natZones.has(subnet.zone) ? [natKey(subnet.zone)] : []),
        ...(hasEgressOnlyGateway ? [EGRESS_ONLY_GATEWAY_KEY] : []),
        ...(hasEndpoint ? [S3_ENDPOINT_KEY] : []),
      ],
    })),
  ].map((table) => ({
    ...table,
    routeCount:
      localRouteCount +
      table.connectionKeys.length +
      // The internet gateway takes "0.0.0.0/0" and "::/0"
      (hasIpv6 && table.kind === 'public' ? 1 : 0),
  }));

  const connections: PlannedConnection[] = [
    ...(publicSubnets.length > 0
      ? [
          {
            key: INTERNET_GATEWAY_KEY,
            type: 'internet-gateway' as const,
            name: named(prefix, 'igw'),
          },
        ]
      : []),
    ...publicSubnets
      .filter((subnet) => natZones.has(subnet.zone))
      .map((subnet) => ({
        key: natKey(subnet.zone),
        type: 'nat-gateway' as const,
        name: named(prefix, `nat-public${subnet.index}-${subnet.zone}`),
      })),
    ...(hasEgressOnlyGateway
      ? [
          {
            key: EGRESS_ONLY_GATEWAY_KEY,
            type: 'egress-only-internet-gateway' as const,
            name: named(prefix, 'eigw'),
          },
        ]
      : []),
    ...(hasEndpoint
      ? [{ key: S3_ENDPOINT_KEY, type: 'vpc-endpoint' as const, name: named(prefix, 'vpce-s3') }]
      : []),
  ];

  return { vpcName: named(prefix, 'vpc'), subnets, routeTables, connections };
}
