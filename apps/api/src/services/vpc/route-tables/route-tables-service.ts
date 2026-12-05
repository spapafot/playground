import {
  AssociateRouteTableCommand,
  CreateRouteCommand,
  type CreateRouteCommandInput,
  CreateRouteTableCommand,
  DeleteRouteCommand,
  type DeleteRouteCommandInput,
  DeleteRouteTableCommand,
  DescribeRouteTablesCommand,
  DisassociateRouteTableCommand,
  type EC2Client,
  ReplaceRouteCommand,
  ReplaceRouteTableAssociationCommand,
  type Route,
  type RouteTable,
  type Subnet,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { describeSubnets, listVpcNames } from '../subnets/subnets-service.js';
import { VpcRequestError } from '../vpc-errors.js';
import { listRouteTables, mainRouteTable } from '../vpc-lookups.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const LOCAL_GATEWAY_ID = 'local';
const PROPAGATED_ORIGIN = 'EnableVgwRoutePropagation';

/** The targets Edit routes offers; only these were probed against the emulator. */
export const EDITABLE_TARGET_TYPES = [
  'internet-gateway',
  'nat-gateway',
  'network-interface',
  'instance',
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

export interface RouteTableSummary {
  routeTableId: string;
  name: string | null;
  vpcId: string | null;
  vpcName: string | null;
  main: boolean;
  /** The association that makes this the main table, for "Set main route table". */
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
  if (gatewayId?.startsWith('vpce-')) {
    return { targetId: gatewayId, targetType: 'gateway-endpoint' };
  }
  if (route.NatGatewayId) return { targetId: route.NatGatewayId, targetType: 'nat-gateway' };
  // A route to an instance can also name the instance's interface; the instance wins
  if (route.InstanceId) return { targetId: route.InstanceId, targetType: 'instance' };
  if (route.NetworkInterfaceId) {
    return { targetId: route.NetworkInterfaceId, targetType: 'network-interface' };
  }
  const otherTarget =
    gatewayId ??
    route.EgressOnlyInternetGatewayId ??
    route.VpcPeeringConnectionId ??
    route.TransitGatewayId ??
    route.CarrierGatewayId ??
    route.LocalGatewayId ??
    route.CoreNetworkArn ??
    null;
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

export function toRouteTableSummary(
  table: RouteTable,
  vpcNames: ReadonlyMap<string, string | null>,
): RouteTableSummary {
  const associations = table.Associations ?? [];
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

/** IPv6 blocks compare in lower case; IPv4 blocks as typed. */
export function destinationKey(destination: string): string {
  return destination.trim().toLowerCase();
}

function isEditable(route: RouteSummary): boolean {
  return (EDITABLE_TARGET_TYPES as readonly string[]).includes(route.targetType);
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
 * reuses one of their destinations is refused, as is a repeated destination, because the
 * emulator silently replaces a duplicate CreateRoute.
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
  return destination.includes(':')
    ? { DestinationIpv6CidrBlock: destination }
    : { DestinationCidrBlock: destination };
}

function targetFields(route: RouteInput): Partial<CreateRouteCommandInput> {
  switch (route.targetType) {
    case 'internet-gateway':
      return { GatewayId: route.targetId };
    case 'nat-gateway':
      return { NatGatewayId: route.targetId };
    case 'network-interface':
      return { NetworkInterfaceId: route.targetId };
    case 'instance':
      return { InstanceId: route.targetId };
  }
}

export async function saveRoutes(
  client: EC2Client,
  routeTableId: string,
  desired: readonly RouteInput[],
): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
  const changes = planRouteChanges((table.Routes ?? []).map(toRouteSummary), desired);
  for (const destination of changes.deletes) {
    const input: DeleteRouteCommandInput = {
      RouteTableId: routeTableId,
      ...destinationFields(destination),
    };
    await client.send(new DeleteRouteCommand(input));
  }
  for (const route of changes.replaces) {
    await client.send(
      new ReplaceRouteCommand({
        RouteTableId: routeTableId,
        ...destinationFields(route.destination),
        ...targetFields(route),
      }),
    );
  }
  for (const route of changes.creates) {
    await client.send(
      new CreateRouteCommand({
        RouteTableId: routeTableId,
        ...destinationFields(route.destination),
        ...targetFields(route),
      }),
    );
  }
}

export type AssociationChange =
  | { kind: 'associate'; subnetId: string }
  | { kind: 'replace'; subnetId: string; associationId: string }
  | { kind: 'disassociate'; subnetId: string; associationId: string };

/**
 * Edit subnet associations: subnets that leave get DisassociateRouteTable (and fall back to the
 * main table); subnets that join get AssociateRouteTable, or ReplaceRouteTableAssociation when
 * another table holds their explicit association.
 */
export function planAssociationChanges(
  vpcTables: readonly RouteTable[],
  routeTableId: string,
  desiredSubnetIds: readonly string[],
): AssociationChange[] {
  const explicitBySubnet = new Map<string, { tableId: string; associationId: string }>();
  for (const table of vpcTables) {
    for (const association of table.Associations ?? []) {
      if (association.SubnetId && association.RouteTableAssociationId) {
        explicitBySubnet.set(association.SubnetId, {
          tableId: table.RouteTableId ?? '',
          associationId: association.RouteTableAssociationId,
        });
      }
    }
  }
  const desired = new Set(desiredSubnetIds);
  const changes: AssociationChange[] = [];
  for (const [subnetId, explicit] of explicitBySubnet) {
    if (explicit.tableId === routeTableId && !desired.has(subnetId)) {
      changes.push({ kind: 'disassociate', subnetId, associationId: explicit.associationId });
    }
  }
  for (const subnetId of desired) {
    const explicit = explicitBySubnet.get(subnetId);
    if (!explicit) changes.push({ kind: 'associate', subnetId });
    else if (explicit.tableId !== routeTableId) {
      changes.push({ kind: 'replace', subnetId, associationId: explicit.associationId });
    }
  }
  return changes;
}

export async function saveSubnetAssociations(
  client: EC2Client,
  routeTableId: string,
  subnetIds: readonly string[],
): Promise<void> {
  const table = await describeRouteTable(client, routeTableId);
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
  for (const change of planAssociationChanges(vpcTables, routeTableId, subnetIds)) {
    if (change.kind === 'associate') {
      await client.send(
        new AssociateRouteTableCommand({ RouteTableId: routeTableId, SubnetId: change.subnetId }),
      );
    } else if (change.kind === 'replace') {
      await client.send(
        new ReplaceRouteTableAssociationCommand({
          AssociationId: change.associationId,
          RouteTableId: routeTableId,
        }),
      );
    } else {
      await client.send(new DisassociateRouteTableCommand({ AssociationId: change.associationId }));
    }
  }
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
