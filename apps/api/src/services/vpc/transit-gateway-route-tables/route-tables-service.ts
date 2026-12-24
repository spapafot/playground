import {
  CreateTransitGatewayRouteTableCommand,
  DeleteTransitGatewayRouteTableCommand,
  DescribeTransitGatewayRouteTablesCommand,
  type EC2Client,
  paginateDescribeTransitGatewayRouteTables,
  paginateGetTransitGatewayPrefixListReferences,
  paginateGetTransitGatewayRouteTableAssociations,
  paginateGetTransitGatewayRouteTablePropagations,
  SearchTransitGatewayRoutesCommand,
  type TransitGatewayRoute,
  type TransitGatewayRouteTable,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';

/** Every state a route can have; the search needs a filter. */
const ROUTE_STATES = ['active', 'blackhole', 'pending', 'deleting'];

export interface TransitGatewayRouteTableSummary {
  routeTableId: string;
  name: string | null;
  transitGatewayId: string | null;
  state: string | null;
  isDefaultAssociation: boolean;
  isDefaultPropagation: boolean;
  creationTime: string | null;
  tags: Ec2Tag[];
}

export interface AttachedResource {
  attachmentId: string;
  resourceType: string | null;
  resourceId: string | null;
}

export interface TableAttachment extends AttachedResource {
  /** "associated" or "enabled", or the state on the way there. */
  state: string | null;
}

export interface TransitGatewayRouteSummary {
  destination: string;
  /** Set for a route that comes from a prefix list reference. */
  prefixListId: string | null;
  /** "static" or "propagated". */
  type: string | null;
  state: string | null;
  /** Empty for a route that drops its traffic. */
  attachments: AttachedResource[];
}

export interface PrefixListReference {
  prefixListId: string;
  state: string | null;
  /** Null when the traffic is dropped. */
  attachment: AttachedResource | null;
}

export interface TransitGatewayRouteTableDetail extends TransitGatewayRouteTableSummary {
  associations: TableAttachment[];
  propagations: TableAttachment[];
  prefixListReferences: PrefixListReference[];
  routes: TransitGatewayRouteSummary[];
}

export interface CreateTransitGatewayRouteTableInput {
  name?: string;
  transitGatewayId: string;
  tags: Ec2Tag[];
}

function toSummary(table: TransitGatewayRouteTable): TransitGatewayRouteTableSummary {
  return {
    routeTableId: table.TransitGatewayRouteTableId ?? '',
    name: nameFromTags(table.Tags),
    transitGatewayId: table.TransitGatewayId ?? null,
    state: table.State ?? null,
    isDefaultAssociation: table.DefaultAssociationRouteTable ?? false,
    isDefaultPropagation: table.DefaultPropagationRouteTable ?? false,
    creationTime: toIsoTime(table.CreationTime),
    tags: toTags(table.Tags),
  };
}

function toAttachedResource(attachment: {
  TransitGatewayAttachmentId?: string;
  ResourceType?: string;
  ResourceId?: string;
}): AttachedResource {
  return {
    attachmentId: attachment.TransitGatewayAttachmentId ?? '',
    resourceType: attachment.ResourceType ?? null,
    resourceId: attachment.ResourceId ?? null,
  };
}

function toRoute(route: TransitGatewayRoute): TransitGatewayRouteSummary {
  return {
    destination: route.DestinationCidrBlock ?? '',
    prefixListId: route.PrefixListId ?? null,
    type: route.Type ?? null,
    state: route.State ?? null,
    attachments: (route.TransitGatewayAttachments ?? []).map(toAttachedResource),
  };
}

export async function listTransitGatewayRouteTables(
  client: EC2Client,
): Promise<TransitGatewayRouteTableSummary[]> {
  const tables = await collect(
    paginateDescribeTransitGatewayRouteTables({ client }, {}),
    (page) => page.TransitGatewayRouteTables,
  );
  return tables.map(toSummary);
}

async function describeRouteTable(
  client: EC2Client,
  routeTableId: string,
): Promise<TransitGatewayRouteTable> {
  const output = await client.send(
    new DescribeTransitGatewayRouteTablesCommand({ TransitGatewayRouteTableIds: [routeTableId] }),
  );
  const table = output.TransitGatewayRouteTables?.[0];
  if (!table) {
    throw notFoundError(
      'InvalidRouteTableID.NotFound',
      'transit gateway route table',
      routeTableId,
    );
  }
  return table;
}

export async function getTransitGatewayRouteTable(
  client: EC2Client,
  routeTableId: string,
): Promise<TransitGatewayRouteTableDetail> {
  // First, so that a missing table answers its own error
  const table = await describeRouteTable(client, routeTableId);
  const input = { TransitGatewayRouteTableId: routeTableId };
  const [associations, propagations, references, routes] = await Promise.all([
    collect(
      paginateGetTransitGatewayRouteTableAssociations({ client }, input),
      (page) => page.Associations,
    ),
    collect(
      paginateGetTransitGatewayRouteTablePropagations({ client }, input),
      (page) => page.TransitGatewayRouteTablePropagations,
    ),
    collect(
      paginateGetTransitGatewayPrefixListReferences({ client }, input),
      (page) => page.TransitGatewayPrefixListReferences,
    ),
    client.send(
      new SearchTransitGatewayRoutesCommand({
        ...input,
        Filters: [{ Name: 'state', Values: ROUTE_STATES }],
      }),
    ),
  ]);
  return {
    ...toSummary(table),
    associations: associations.map((item) => ({
      ...toAttachedResource(item),
      state: item.State ?? null,
    })),
    propagations: propagations.map((item) => ({
      ...toAttachedResource(item),
      state: item.State ?? null,
    })),
    prefixListReferences: references.map((reference) => ({
      prefixListId: reference.PrefixListId ?? '',
      state: reference.State ?? null,
      attachment: reference.TransitGatewayAttachment
        ? toAttachedResource(reference.TransitGatewayAttachment)
        : null,
    })),
    routes: (routes.Routes ?? []).map(toRoute),
  };
}

export async function createTransitGatewayRouteTable(
  client: EC2Client,
  input: CreateTransitGatewayRouteTableInput,
): Promise<TransitGatewayRouteTableSummary> {
  const output = await client.send(
    new CreateTransitGatewayRouteTableCommand({
      TransitGatewayId: input.transitGatewayId,
      TagSpecifications: nameTagSpecifications(
        'transit-gateway-route-table',
        input.name,
        input.tags,
      ),
    }),
  );
  if (!output.TransitGatewayRouteTable) {
    throw new Error('CreateTransitGatewayRouteTable returned no route table.');
  }
  return toSummary(output.TransitGatewayRouteTable);
}

/** EC2 refuses it for a default table and while an attachment is associated. */
export async function deleteTransitGatewayRouteTable(
  client: EC2Client,
  routeTableId: string,
): Promise<void> {
  await client.send(
    new DeleteTransitGatewayRouteTableCommand({ TransitGatewayRouteTableId: routeTableId }),
  );
}
