import {
  egressOnlyGatewayPaths,
  endpointPaths,
  natGatewayPaths,
  peeringConnectionPaths,
  transitGatewayPaths,
  virtualPrivateGatewayPaths,
  vpcPaths,
} from '../../vpc-paths';
import type { ResourceMapConnectionType, VpcResourceMap } from '../../vpcs/vpcs-types';

/**
 * The resource map as data: four columns (VPC, subnets by Availability Zone, route tables,
 * network connections) and the edges between them. The VPC details tab builds it from the
 * resource-map API, the Create VPC Preview from the form; the view only draws it.
 */

export type ResourceMapColumn = 'vpc' | 'subnets' | 'route-tables' | 'connections';

export interface ResourceMapNode {
  /** A resource ID, or a planned resource's key in the Preview. */
  id: string;
  column: ResourceMapColumn;
  /** The Name tag, else the ID (the resource type in the Preview without names). */
  label: string;
  /** The "Show all details" line: CIDR, route count or connection type. */
  detail: string | null;
  /** The resource's Playground page, where there is one. */
  href: string | null;
  /** Preview subnets only: the console marks private subnets with a blue square badge. */
  subnetKind?: 'public' | 'private';
}

export interface ResourceMapZoneGroup {
  zone: string;
  /** The zone's last letter, shown as the subnets' badge ("a" for us-east-1a). */
  zoneLetter: string;
  subnets: ResourceMapNode[];
}

export interface ResourceMapEdge {
  from: string;
  to: string;
}

export interface ResourceMapModel {
  vpc: ResourceMapNode;
  zoneGroups: ResourceMapZoneGroup[];
  routeTables: ResourceMapNode[];
  connections: ResourceMapNode[];
  /** VPC to every subnet, subnet to its route table, route table to its routes' targets. */
  edges: ResourceMapEdge[];
}

type NodeInput = Omit<ResourceMapNode, 'column'>;

/** What both sources provide; the model adds the columns, zone groups and edges. */
export interface ResourceMapInput {
  vpc: NodeInput;
  subnets: Array<NodeInput & { zone: string | null; routeTableId: string | null }>;
  routeTables: Array<NodeInput & { connectionIds: readonly string[] }>;
  connections: NodeInput[];
}

const MISSING_ZONE = '-';

export const CONNECTION_TYPE_LABELS: Record<ResourceMapConnectionType, string> = {
  'internet-gateway': 'Internet gateway',
  'egress-only-internet-gateway': 'Egress-only internet gateway',
  'carrier-gateway': 'Carrier gateway',
  'nat-gateway': 'NAT gateway',
  'virtual-private-gateway': 'Virtual private gateway',
  'transit-gateway': 'Transit gateway',
  'peering-connection': 'Peering connection',
  'vpc-endpoint': 'VPC endpoint',
};

export function zoneLetter(zone: string): string {
  return zone === MISSING_ZONE ? MISSING_ZONE : zone.slice(-1);
}

export function formatRouteCount(count: number): string {
  return count === 1 ? '1 route' : `${count} routes`;
}

function toNode(node: NodeInput, column: ResourceMapColumn): ResourceMapNode {
  return {
    id: node.id,
    column,
    label: node.label,
    detail: node.detail,
    href: node.href,
    subnetKind: node.subnetKind,
  };
}

function groupByZone(subnets: ResourceMapInput['subnets']): ResourceMapZoneGroup[] {
  const groups = new Map<string, ResourceMapNode[]>();
  for (const subnet of subnets) {
    const zoneName = subnet.zone ?? MISSING_ZONE;
    const nodes = groups.get(zoneName) ?? [];
    nodes.push(toNode(subnet, 'subnets'));
    groups.set(zoneName, nodes);
  }
  return [...groups.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([zone, nodes]) => ({ zone, zoneLetter: zoneLetter(zone), subnets: nodes }));
}

export function buildResourceMapModel(input: ResourceMapInput): ResourceMapModel {
  const routeTableIds = new Set(input.routeTables.map((table) => table.id));
  const connectionIds = new Set(input.connections.map((connection) => connection.id));
  const edges: ResourceMapEdge[] = [
    ...input.subnets.map((subnet) => ({ from: input.vpc.id, to: subnet.id })),
    ...input.subnets.flatMap((subnet) =>
      subnet.routeTableId && routeTableIds.has(subnet.routeTableId)
        ? [{ from: subnet.id, to: subnet.routeTableId }]
        : [],
    ),
    ...input.routeTables.flatMap((table) =>
      table.connectionIds
        .filter((connectionId) => connectionIds.has(connectionId))
        .map((connectionId) => ({ from: table.id, to: connectionId })),
    ),
  ];
  return {
    vpc: toNode(input.vpc, 'vpc'),
    zoneGroups: groupByZone(input.subnets),
    routeTables: input.routeTables.map((table) => toNode(table, 'route-tables')),
    connections: input.connections.map((connection) => toNode(connection, 'connections')),
    edges,
  };
}

export function subnetCount(model: ResourceMapModel): number {
  return model.zoneGroups.reduce((sum, group) => sum + group.subnets.length, 0);
}

function reachable(start: string, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const pending = [start];
  while (pending.length > 0) {
    const id = pending.pop() ?? '';
    for (const neighbour of next(id)) {
      if (!seen.has(neighbour)) {
        seen.add(neighbour);
        pending.push(neighbour);
      }
    }
  }
  return seen;
}

/**
 * The chain a hovered, focused or pressed node highlights: the node, everything it leads to
 * towards the connections, and everything that leads to it from the VPC. A subnet highlights
 * the VPC, its route table and that table's connections; the VPC highlights everything linked.
 */
export function connectedNodeIds(model: ResourceMapModel, nodeId: string): Set<string> {
  const downstream = reachable(nodeId, (id) =>
    model.edges.filter((edge) => edge.from === id).map((edge) => edge.to),
  );
  const upstream = reachable(nodeId, (id) =>
    model.edges.filter((edge) => edge.to === id).map((edge) => edge.from),
  );
  return new Set([nodeId, ...downstream, ...upstream]);
}

/** Edges whose two ends are in the highlighted chain. */
export function isEdgeHighlighted(edge: ResourceMapEdge, highlighted: ReadonlySet<string>) {
  return highlighted.has(edge.from) && highlighted.has(edge.to);
}

interface VpcNodeSource {
  vpcId: string;
  name: string | null;
  cidrBlock: string | null;
}

/** The page of each connection type that has one. */
const CONNECTION_PAGES: Partial<Record<ResourceMapConnectionType, (id: string) => string>> = {
  'internet-gateway': vpcPaths.internetGateway,
  'egress-only-internet-gateway': egressOnlyGatewayPaths.details,
  'peering-connection': peeringConnectionPaths.details,
  'nat-gateway': natGatewayPaths.details,
  'virtual-private-gateway': virtualPrivateGatewayPaths.details,
  'transit-gateway': transitGatewayPaths.details,
  'vpc-endpoint': endpointPaths.details,
};

/**
 * The VPC details tab and the list's split panel: the resource-map API's data with Playground's
 * links. The VPC node links to its page only where that is another page (the split panel).
 */
export function modelFromVpcResourceMap(
  vpc: VpcNodeSource,
  resourceMap: VpcResourceMap,
  vpcHref: string | null = null,
): ResourceMapModel {
  return buildResourceMapModel({
    vpc: { id: vpc.vpcId, label: vpc.name ?? vpc.vpcId, detail: vpc.cidrBlock, href: vpcHref },
    subnets: resourceMap.subnets.map((subnet) => ({
      id: subnet.subnetId,
      label: subnet.name ?? subnet.subnetId,
      detail: subnet.cidrBlock,
      href: vpcPaths.subnet(subnet.subnetId),
      zone: subnet.availabilityZone,
      routeTableId: subnet.routeTableId,
    })),
    routeTables: resourceMap.routeTables.map((table) => ({
      id: table.routeTableId,
      label: table.name ?? table.routeTableId,
      detail: formatRouteCount(table.routeCount),
      href: vpcPaths.routeTable(table.routeTableId),
      connectionIds: table.connectionIds,
    })),
    connections: resourceMap.connections.map((connection) => ({
      id: connection.id,
      label: connection.name ?? connection.id,
      detail: CONNECTION_TYPE_LABELS[connection.type],
      href: CONNECTION_PAGES[connection.type]?.(connection.id) ?? null,
    })),
  });
}
