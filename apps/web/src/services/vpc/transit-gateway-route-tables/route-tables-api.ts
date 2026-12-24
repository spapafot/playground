import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { createResourceApi } from '../resource-api';
import type { AttachedResource } from '../transit-gateway-attachments/attached-resource';

/** Mirrors TransitGatewayRouteTableSummary of /api/vpc/transit-gateway-route-tables. */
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

export interface AttachmentReference extends AttachedResource {
  attachmentId: string;
}

/** An association or a propagation. */
export interface TableAttachment extends AttachmentReference {
  state: string | null;
}

export interface TransitGatewayRoute {
  destination: string;
  prefixListId: string | null;
  /** "static" or "propagated". */
  type: string | null;
  state: string | null;
  /** Empty for a route that drops its traffic. */
  attachments: AttachmentReference[];
}

export interface PrefixListReference {
  prefixListId: string;
  state: string | null;
  /** Null when the traffic is dropped. */
  attachment: AttachmentReference | null;
}

export interface TransitGatewayRouteTableDetail extends TransitGatewayRouteTableSummary {
  associations: TableAttachment[];
  propagations: TableAttachment[];
  prefixListReferences: PrefixListReference[];
  routes: TransitGatewayRoute[];
}

export interface CreateTransitGatewayRouteTableInput {
  name?: string;
  transitGatewayId: string;
  tags: Ec2Tag[];
}

/** The two lists of attachments a route table has. */
export type AttachmentListKind = 'associations' | 'propagations';

export interface StaticRouteInput {
  destination: string;
  /** The attachment, or null to drop the traffic. */
  target: string | null;
}

export interface PrefixListReferenceInput {
  prefixListId: string;
  target: string | null;
}

const summaries = createResourceApi<
  TransitGatewayRouteTableSummary,
  CreateTransitGatewayRouteTableInput
>({
  segment: 'transit-gateway-route-tables',
  singular: 'transitGatewayRouteTable',
  plural: 'transitGatewayRouteTables',
});

const { pathOf } = summaries;

function attachmentPath(tableId: string, kind: AttachmentListKind, attachmentId: string): string {
  return `${pathOf(tableId)}/${kind}/${encodeURIComponent(attachmentId)}`;
}

function referencePath(tableId: string, prefixListId: string): string {
  return `${pathOf(tableId)}/prefix-list-references/${encodeURIComponent(prefixListId)}`;
}

export const routeTablesApi = {
  ...summaries,
  getDetail: async (tableId: string): Promise<TransitGatewayRouteTableDetail> =>
    (await request<{ transitGatewayRouteTable: TransitGatewayRouteTableDetail }>(pathOf(tableId)))
      .transitGatewayRouteTable,

  addAttachment: (tableId: string, kind: AttachmentListKind, attachmentId: string) =>
    request<void>(attachmentPath(tableId, kind, attachmentId), { method: 'PUT' }),
  removeAttachment: (tableId: string, kind: AttachmentListKind, attachmentId: string) =>
    request<void>(attachmentPath(tableId, kind, attachmentId), { method: 'DELETE' }),

  createRoute: (tableId: string, route: StaticRouteInput) =>
    request<void>(`${pathOf(tableId)}/routes`, { method: 'POST', body: route }),
  replaceRoute: (tableId: string, route: StaticRouteInput) =>
    request<void>(`${pathOf(tableId)}/routes`, { method: 'PUT', body: route }),
  deleteRoute: (tableId: string, destination: string) =>
    request<void>(`${pathOf(tableId)}/routes?destination=${encodeURIComponent(destination)}`, {
      method: 'DELETE',
    }),

  createReference: (tableId: string, { prefixListId, target }: PrefixListReferenceInput) =>
    request<void>(referencePath(tableId, prefixListId), { method: 'POST', body: { target } }),
  updateReference: (tableId: string, { prefixListId, target }: PrefixListReferenceInput) =>
    request<void>(referencePath(tableId, prefixListId), { method: 'PUT', body: { target } }),
  deleteReference: (tableId: string, prefixListId: string) =>
    request<void>(referencePath(tableId, prefixListId), { method: 'DELETE' }),
};
