import {
  AssociateRouteTableCommand,
  CreateRouteCommand,
  type CreateRouteCommandInput,
  CreateRouteTableCommand,
  DeleteRouteCommand,
  DeleteRouteTableCommand,
  DescribeRouteTablesCommand,
  DisableVgwRoutePropagationCommand,
  DisassociateRouteTableCommand,
  type EC2Client,
  EnableVgwRoutePropagationCommand,
  ReplaceRouteCommand,
  ReplaceRouteTableAssociationCommand,
  type Route,
  type RouteTable,
  type RouteTableAssociation,
  type Subnet,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { applyAllOrNothing, type Change } from '../all-or-nothing.js';
import { assertUnchanged } from '../stale-edits.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { describeSubnets, listVpcNames } from '../subnets/subnets-service.js';
import { alignIpv4Cidr, normalizeIpv6Cidr } from '../vpc-cidrs.js';
import { VpcRequestError } from '../vpc-errors.js';
import { listRouteTables, mainRouteTable } from '../vpc-lookups.js';
import { waitUntil } from '../vpcs/wait.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const LOCAL_GATEWAY_ID = 'local';
const PROPAGATED_ORIGIN = 'EnableVgwRoutePropagation';
const DISASSOCIATED_STATE = 'disassociated';
const CHANGING_ASSOCIATION_STATES = new Set(['associating', 'disassociating']);

/** The targets Edit routes offers. */
export const EDITABLE_TARGET_TYPES = [
  'egress-only-internet-gateway',
  'gateway-load-balancer-endpoint',
  'instance',
  'internet-gateway',
  'nat-gateway',
  'network-interface',
  'peering-connection',
  'transit-gateway',
  'virtual-private-gateway',
] as const;

export type EditableTargetType = (typeof EDITABLE_TARGET_TYPES)[number];

/** "gateway-endpoint" routes belong to an S3 or DynamoDB gateway endpoint (pl- to vpce-). */
export type RouteTargetType = 'local' | EditableTargetType | 'gateway-endpoint' | 'other';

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
  /** "associating", "associated" or "disassociating". */
  state: string | null;
}

export interface RouteTableSummary {
  routeTableId: string;
  name: string | null;
  vpcId: string | null;
  vpcName: string | null;
  main: boolean;
  /** The association that makes this the main table, for "Set main route table". */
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
  /** The subnets explicitly associated with this table, with their names and blocks. */
  explicitSubnets: RouteTableSubnet[];
  /** Main table only: the VPC's subnets without an explicit association. Empty otherwise. */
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

function targetOf(route: Route): { targetId: string | null; targetType: RouteTargetType } {
  const gatewayId = route.GatewayId;
  if (gatewayId === LOCAL_GATEWAY_ID) return { targetId: gatewayId, targetType: 'local' };
  if (gatewayId?.startsWith('igw-')) return { targetId: gatewayId, targetType: 'internet-gateway' };
  if (gatewayId?.startsWith('vgw-')) {
    return { targetId: gatewayId, targetType: 'virtual-private-gateway' };
  }
  if (gatewayId?.startsWith('vpce-')) {
    // Both kinds of endpoint read back as a gateway. A gateway endpoint routes a prefix list of
    // AWS, which no other route can have as its destination.
    const targetType = route.DestinationPrefixListId
      ? 'gateway-endpoint'
      : 'gateway-load-balancer-endpoint';
    return { targetId: gatewayId, targetType };
  }
  if (route.EgressOnlyInternetGatewayId) {
    return {
      targetId: route.EgressOnlyInternetGatewayId,
      targetType: 'egress-only-internet-gateway',
    };
  }
  if (route.VpcPeeringConnectionId) {
    return { targetId: route.VpcPeeringConnectionId, targetType: 'peering-connection' };
  }
  if (route.TransitGatewayId) {
    return { targetId: route.TransitGatewayId, targetType: 'transit-gateway' };
  }
  if (route.NatGatewayId) return { targetId: route.NatGatewayId, targetType: 'nat-gateway' };
  // A route to an instance can also name the instance's interface; the instance wins
  if (route.InstanceId) return { targetId: route.InstanceId, targetType: 'instance' };
  if (route.NetworkInterfaceId) {
    return { targetId: route.NetworkInterfaceId, targetType: 'network-interface' };
  }
  const otherTarget =
    gatewayId ?? route.CarrierGatewayId ?? route.LocalGatewayId ?? route.CoreNetworkArn ?? null;
  return { targetId: otherTarget, targetType: 'other' };
}

export function toRouteSummary(route: Route): RouteSummary {
  const destinationType = route.DestinationPrefixListId
    ? 'prefix-list'
    : route.DestinationIpv6CidrBlock
      ? 'ipv6'
      : 'ipv4';
  return {
    destination:
      route.DestinationCidrBlock ??
      route.DestinationIpv6CidrBlock ??
      route.DestinationPrefixListId ??
      '',
    destinationType,
    ...targetOf(route),
    state: route.State ?? null,
    origin: route.Origin ?? null,
    propagated: route.Origin === PROPAGATED_ORIGIN,
  };
}

/** Without the ones a gateway had before: the emulator keeps listing them as disassociated. */
function liveAssociations(table: RouteTable): RouteTableAssociation[] {
  return (table.Associations ?? []).filter(
    (association) => association.AssociationState?.State !== DISASSOCIATED_STATE,
  );
}

export function toRouteTableSummary(
  table: RouteTable,
  vpcNames: ReadonlyMap<string, string | null>,
): RouteTableSummary {
  const associations = liveAssociations(table);
  const mainAssociation = associations.find((association) => association.Main);
  const vpcId = table.VpcId ?? null;
  return {
    routeTableId: table.RouteTableId ?? '',
    name: nameFromTags(table.Tags),
    vpcId,
    vpcName: vpcId ? (vpcNames.get(vpcId) ?? null) : null,
    main: mainAssociation !== undefined,
    mainAssociationId: mainAssociation?.RouteTableAssociationId ?? null,
    subnetAssociations: associations.flatMap((association) =>
      association.SubnetId && association.RouteTableAssociationId
        ? [{ subnetId: association.SubnetId, associationId: association.RouteTableAssociationId }]
        : [],
    ),
    edgeAssociations: associations.flatMap((association) =>
      association.GatewayId && association.RouteTableAssociationId
        ? [
            {
              gatewayId: association.GatewayId,
              associationId: association.RouteTableAssociationId,
              state: association.AssociationState?.State ?? null,
            },
          ]
        : [],
    ),
    propagatingGatewayIds: (table.PropagatingVgws ?? []).flatMap(
      ({ GatewayId }) => GatewayId ?? [],
    ),
    routes: (table.Routes ?? []).map(toRouteSummary),
    ownerId: table.OwnerId ?? null,
    tags: toTags(table.Tags),
  };
}

function toRouteTableSubnet(subnet: Subnet): RouteTableSubnet {
  return {
    subnetId: subnet.SubnetId ?? '',
    name: nameFromTags(subnet.Tags),
    cidrBlock: subnet.CidrBlock ?? null,
  };
}

export async function describeRouteTable(
  client: EC2Client,
  routeTableId: string,
): Promise<RouteTable> {
  const output = await client.send(
    new DescribeRouteTablesCommand({ RouteTableIds: [routeTableId] }),
  );
  const table = output.RouteTables?.[0];
  if (!table) {
    throw new VpcRequestError(
      'InvalidRouteTableID.NotFound',
      `The route table ID '${routeTableId}' does not exist`,
      HTTP_NOT_FOUND,
    );
  }
  return table;
}

export async function listRouteTableSummaries(
  client: EC2Client,
  vpcId?: string,
): Promise<RouteTableSummary[]> {
  const [tables, vpcNames] = await Promise.all([
    listRouteTables(client, vpcId),
    listVpcNames(client, vpcId),
  ]);
  return tables.map((table) => toRouteTableSummary(table, vpcNames));
}

export async function getRouteTable(
  client: EC2Client,
  routeTableId: string,
): Promise<RouteTableDetail> {
  const table = await describeRouteTable(client, routeTableId);
  const vpcId = table.VpcId ?? '';
  const [vpcTables, subnets, vpcNames] = await Promise.all([
    listRouteTables(client, vpcId),
    describeSubnets(client, vpcId),
    listVpcNames(client, vpcId),
  ]);
  const summary = toRouteTableSummary(table, vpcNames);
  const explicitIds = new Set(
    summary.subnetAssociations.map((association) => association.subnetId),
  );
  const associatedAnywhere = new Set(
    vpcTables.flatMap((vpcTable) =>
      (vpcTable.Associations ?? []).flatMap((association) =>
        association.SubnetId ? [association.SubnetId] : [],
      ),
    ),
  );
  return {
    ...summary,
    explicitSubnets: subnets
      .filter((subnet) => explicitIds.has(subnet.SubnetId ?? ''))
      .map(toRouteTableSubnet),
    implicitSubnets: summary.main
      ? subnets
          .filter((subnet) => !associatedAnywhere.has(subnet.SubnetId ?? ''))
          .map(toRouteTableSubnet)
      : [],
  };
}

export async function createRouteTable(
  client: EC2Client,
  input: CreateRouteTableInput,
): Promise<RouteTableSummary> {
  const output = await client.send(
    new CreateRouteTableCommand({
      VpcId: input.vpcId,
      TagSpecifications: nameTagSpecifications('route-table', input.name, input.tags),
    }),
  );
  if (!output.RouteTable) throw new Error('CreateRouteTable returned no route table.');
  return toRouteTableSummary(output.RouteTable, await listVpcNames(client, input.vpcId));
}

export async function deleteRouteTable(client: EC2Client, routeTableId: string): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
  if ((table.Associations ?? []).some((association) => association.Main)) {
    throw new VpcRequestError(
      'MAIN_ROUTE_TABLE',
      `${routeTableId} is the main route table of its VPC and cannot be deleted. Set another route table as the main route table first.`,
    );
  }
  await client.send(new DeleteRouteTableCommand({ RouteTableId: routeTableId }));
}

export function isPrefixListId(destination: string): boolean {
  return destination.startsWith('pl-');
}

const IPV4_BLOCK = /^[\d.]+\/\d+$/;

/**
 * Blocks compare by their network in one spelling: EC2 takes 2001:0db8::/32 for the route of
 * 2001:db8::/32. Prefix lists compare in lower case.
 */
export function destinationKey(destination: string): string {
  const text = destination.trim().toLowerCase();
  if (IPV4_BLOCK.test(text)) return alignIpv4Cidr(text);
  return text.includes(':') ? normalizeIpv6Cidr(text) : text;
}

/** A propagated route comes and goes with the propagation, whatever its target. */
function isEditable(route: RouteSummary): route is RouteSummary & RouteInput {
  return (
    !route.propagated && (EDITABLE_TARGET_TYPES as readonly string[]).includes(route.targetType)
  );
}

export interface RouteChanges {
  deletes: string[];
  replaces: RouteInput[];
  creates: RouteInput[];
}

/**
 * What saving Edit routes takes: DeleteRoute for the editable routes that are gone, ReplaceRoute
 * for a destination whose target changed, CreateRoute for new destinations. The local route,
 * gateway endpoint routes and other read-only routes are never touched; a desired route that
 * reuses one of their destinations is refused, as is a repeated destination.
 */
export function planRouteChanges(
  current: readonly RouteSummary[],
  desired: readonly RouteInput[],
): RouteChanges {
  const seen = new Set<string>();
  for (const route of desired) {
    const key = destinationKey(route.destination);
    if (seen.has(key)) {
      throw new VpcRequestError(
        'DUPLICATE_ROUTE_DESTINATION',
        `The destination ${route.destination} is used by more than one route.`,
        HTTP_BAD_REQUEST,
      );
    }
    seen.add(key);
  }

  const readOnly = new Map(
    current
      .filter((route) => !isEditable(route))
      .map((route) => [destinationKey(route.destination), route]),
  );
  for (const route of desired) {
    const blocking = readOnly.get(destinationKey(route.destination));
    if (blocking) {
      throw new VpcRequestError(
        'ROUTE_NOT_EDITABLE',
        blocking.targetType === 'local'
          ? `The local route for ${blocking.destination} cannot be changed.`
          : `The route for ${blocking.destination} cannot be changed here.`,
        HTTP_BAD_REQUEST,
      );
    }
  }

  const editable = new Map(
    current.filter(isEditable).map((route) => [destinationKey(route.destination), route]),
  );
  const changes: RouteChanges = { deletes: [], replaces: [], creates: [] };
  for (const route of desired) {
    const existing = editable.get(destinationKey(route.destination));
    if (!existing) changes.creates.push(route);
    else if (existing.targetId !== route.targetId || existing.targetType !== route.targetType) {
      changes.replaces.push(route);
    }
  }
  changes.deletes = [...editable.entries()]
    .filter(([key]) => !seen.has(key))
    .map(([, route]) => route.destination);
  return changes;
}

function destinationFields(destination: string) {
  if (isPrefixListId(destination)) return { DestinationPrefixListId: destination };
  return destination.includes(':')
    ? { DestinationIpv6CidrBlock: destination }
    : { DestinationCidrBlock: destination };
}

function targetFields(route: RouteInput): Partial<CreateRouteCommandInput> {
  switch (route.targetType) {
    case 'internet-gateway':
    case 'virtual-private-gateway':
      return { GatewayId: route.targetId };
    case 'egress-only-internet-gateway':
      return { EgressOnlyInternetGatewayId: route.targetId };
    case 'gateway-load-balancer-endpoint':
      return { VpcEndpointId: route.targetId };
    case 'peering-connection':
      return { VpcPeeringConnectionId: route.targetId };
    case 'transit-gateway':
      return { TransitGatewayId: route.targetId };
    case 'nat-gateway':
      return { NatGatewayId: route.targetId };
    case 'network-interface':
      return { NetworkInterfaceId: route.targetId };
    case 'instance':
      return { InstanceId: route.targetId };
  }
}

function routeKey({ destination, targetType, targetId }: RouteInput): string {
  return [destinationKey(destination), targetType, targetId].join(' ');
}

/** `previous` holds the editable routes that the page showed when it opened. */
export async function saveRoutes(
  client: EC2Client,
  routeTableId: string,
  desired: readonly RouteInput[],
  previous: readonly RouteInput[],
): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
  const current = (table.Routes ?? []).map(toRouteSummary);
  const editable = current.filter(isEditable);
  assertUnchanged(`The routes of ${routeTableId}`, editable.map(routeKey), previous.map(routeKey));
  const changes = planRouteChanges(current, desired);
  const saved = new Map(editable.map((route) => [destinationKey(route.destination), route]));

  const keyOf = (destination: string) => ({
    RouteTableId: routeTableId,
    ...destinationFields(destination),
  });
  const remove = (destination: string) => client.send(new DeleteRouteCommand(keyOf(destination)));
  const create = (route: RouteInput) =>
    client.send(new CreateRouteCommand({ ...keyOf(route.destination), ...targetFields(route) }));
  const replace = (route: RouteInput) =>
    client.send(new ReplaceRouteCommand({ ...keyOf(route.destination), ...targetFields(route) }));
  /** Runs an undo with the route as it was before the save. */
  const restore = (destination: string, undo: (route: RouteInput) => Promise<unknown>) => {
    const route = saved.get(destinationKey(destination));
    return async () => route && undo(route);
  };

  await applyAllOrNothing([
    ...changes.deletes.map((destination) => async () => {
      await remove(destination);
      return restore(destination, create);
    }),
    ...changes.replaces.map((route) => async () => {
      await replace(route);
      return restore(route.destination, replace);
    }),
    ...changes.creates.map((route) => async () => {
      await create(route);
      return () => remove(route.destination);
    }),
  ]);
}

/** What a route table is associated with: subnets, or the gateways at the edge of the VPC. */
export type AssociationKey = 'SubnetId' | 'GatewayId';

export type AssociationChange =
  | { kind: 'associate'; resourceId: string }
  | { kind: 'replace'; resourceId: string; associationId: string; fromTableId: string }
  | { kind: 'disassociate'; resourceId: string; associationId: string };

/**
 * Edit subnet associations and Edit edge associations: resources that leave get
 * DisassociateRouteTable (a subnet falls back to the main table); resources that join get
 * AssociateRouteTable, or ReplaceRouteTableAssociation when another table has them.
 */
export function planAssociationChanges(
  vpcTables: readonly RouteTable[],
  routeTableId: string,
  key: AssociationKey,
  desiredIds: readonly string[],
): AssociationChange[] {
  const current = new Map<string, { tableId: string; associationId: string }>();
  for (const table of vpcTables) {
    for (const association of liveAssociations(table)) {
      const resourceId = association[key];
      if (resourceId && association.RouteTableAssociationId) {
        current.set(resourceId, {
          tableId: table.RouteTableId ?? '',
          associationId: association.RouteTableAssociationId,
        });
      }
    }
  }
  const desired = new Set(desiredIds);
  const changes: AssociationChange[] = [];
  for (const [resourceId, { tableId, associationId }] of current) {
    if (tableId === routeTableId && !desired.has(resourceId)) {
      changes.push({ kind: 'disassociate', resourceId, associationId });
    }
  }
  for (const resourceId of desired) {
    const existing = current.get(resourceId);
    if (!existing) changes.push({ kind: 'associate', resourceId });
    else if (existing.tableId !== routeTableId) {
      changes.push({
        kind: 'replace',
        resourceId,
        associationId: existing.associationId,
        fromTableId: existing.tableId,
      });
    }
  }
  return changes;
}

async function applyAssociationChanges(
  client: EC2Client,
  routeTableId: string,
  key: AssociationKey,
  changes: readonly AssociationChange[],
): Promise<void> {
  const associate = async (resourceId: string) => {
    const { AssociationId } = await client.send(
      new AssociateRouteTableCommand({ RouteTableId: routeTableId, [key]: resourceId }),
    );
    return AssociationId;
  };
  const move = async (associationId: string | undefined, toTableId: string) => {
    const { NewAssociationId } = await client.send(
      new ReplaceRouteTableAssociationCommand({
        AssociationId: associationId,
        RouteTableId: toTableId,
      }),
    );
    return NewAssociationId;
  };
  const disassociate = (associationId: string | undefined) =>
    client.send(new DisassociateRouteTableCommand({ AssociationId: associationId }));

  await applyAllOrNothing(
    changes.map((change): Change => async () => {
      if (change.kind === 'associate') {
        const newId = await associate(change.resourceId);
        return () => disassociate(newId);
      }
      if (change.kind === 'replace') {
        const newId = await move(change.associationId, routeTableId);
        return () => move(newId, change.fromTableId);
      }
      await disassociate(change.associationId);
      return () => associate(change.resourceId);
    }),
  );
}

/** The resources of one kind that a table is associated with. */
function associatedIds(table: RouteTable, key: AssociationKey): string[] {
  return liveAssociations(table).flatMap((association) => association[key] ?? []);
}

export async function saveSubnetAssociations(
  client: EC2Client,
  routeTableId: string,
  subnetIds: readonly string[],
  previousIds: readonly string[],
): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
  assertUnchanged(
    `The subnet associations of ${routeTableId}`,
    associatedIds(table, 'SubnetId'),
    previousIds,
  );
  const vpcId = table.VpcId ?? '';
  const [vpcTables, subnets] = await Promise.all([
    listRouteTables(client, vpcId),
    describeSubnets(client, vpcId),
  ]);
  const vpcSubnetIds = new Set(subnets.map((subnet) => subnet.SubnetId));
  const foreign = subnetIds.filter((subnetId) => !vpcSubnetIds.has(subnetId));
  if (foreign.length > 0) {
    throw new VpcRequestError(
      'InvalidParameterValue',
      `These subnets are not in the route table's VPC ${vpcId}: ${foreign.join(', ')}.`,
      HTTP_BAD_REQUEST,
    );
  }
  const changes = planAssociationChanges(vpcTables, routeTableId, 'SubnetId', subnetIds);
  await applyAssociationChanges(client, routeTableId, 'SubnetId', changes);
}

/** The emulator refuses a gateway that is not attached to the table's VPC. */
export async function saveEdgeAssociations(
  client: EC2Client,
  routeTableId: string,
  gatewayIds: readonly string[],
  previousIds: readonly string[],
): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
  assertUnchanged(
    `The edge associations of ${routeTableId}`,
    associatedIds(table, 'GatewayId'),
    previousIds,
  );
  const vpcId = table.VpcId ?? '';
  const vpcTables = await listRouteTables(client, vpcId);
  const changes = planAssociationChanges(vpcTables, routeTableId, 'GatewayId', gatewayIds);
  await applyAssociationChanges(client, routeTableId, 'GatewayId', changes);
  if (changes.length === 0) return;
  // Unlike a subnet, a gateway takes a moment, and its old association stays listed until then
  await waitUntil(
    async () => (await listRouteTables(client, vpcId)).every((vpcTable) => !isChanging(vpcTable)),
    `the edge associations of ${routeTableId}`,
  );
}

function isChanging(table: RouteTable): boolean {
  return (table.Associations ?? []).some((association) =>
    CHANGING_ASSOCIATION_STATES.has(association.AssociationState?.State ?? ''),
  );
}

/** Moves the VPC's main association to this table; nothing to do when it already is main. */
export async function setMainRouteTable(client: EC2Client, routeTableId: string): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
  if ((table.Associations ?? []).some((association) => association.Main)) return;
  const vpcId = table.VpcId ?? '';
  const mainAssociation = (
    mainRouteTable(await listRouteTables(client, vpcId), vpcId)?.Associations ?? []
  ).find((association) => association.Main);
  if (!mainAssociation?.RouteTableAssociationId) {
    throw new VpcRequestError(
      'InvalidParameterValue',
      `The VPC ${vpcId} has no main route table association to replace.`,
      HTTP_BAD_REQUEST,
    );
  }
  await client.send(
    new ReplaceRouteTableAssociationCommand({
      AssociationId: mainAssociation.RouteTableAssociationId,
      RouteTableId: routeTableId,
    }),
  );
}

/** Edit route propagation: the listed gateways add their routes to the table, the others stop. */
export async function saveRoutePropagation(
  client: EC2Client,
  routeTableId: string,
  gatewayIds: readonly string[],
  previousIds: readonly string[],
): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
  const current = (table.PropagatingVgws ?? []).flatMap(({ GatewayId }) => GatewayId ?? []);
  assertUnchanged(`The route propagation of ${routeTableId}`, current, previousIds);
  const enable = (gatewayId: string) =>
    client.send(
      new EnableVgwRoutePropagationCommand({ RouteTableId: routeTableId, GatewayId: gatewayId }),
    );
  const disable = (gatewayId: string) =>
    client.send(
      new DisableVgwRoutePropagationCommand({ RouteTableId: routeTableId, GatewayId: gatewayId }),
    );
  const leaving = current.filter((id) => !gatewayIds.includes(id));
  const joining = gatewayIds.filter((id) => !current.includes(id));
  await applyAllOrNothing([
    ...leaving.map((id) => async () => {
      await disable(id);
      return () => enable(id);
    }),
    ...joining.map((id) => async () => {
      await enable(id);
      return () => disable(id);
    }),
  ]);
}
