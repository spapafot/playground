import type { TableProps } from '@cloudscape-design/components/table';

import { COLUMN_WIDTHS } from '../components/column-widths';
import { ResourceLink } from '../components/network-links';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { transitGatewayAttachmentPaths, transitGatewayRouteTablePaths } from '../vpc-paths';
import { AttachedResourceLink, formatAttachedResourceType } from './attached-resource';
import type { TransitGatewayAttachmentSummary } from './attachments-api';

type AttachmentColumn = TableProps.ColumnDefinition<TransitGatewayAttachmentSummary>;

export const ATTACHMENT_ID_COLUMN: AttachmentColumn = {
  id: 'id',
  header: 'Transit gateway attachment ID',
  minWidth: COLUMN_WIDTHS.id,
  cell: (attachment) => (
    <ResourceLink paths={transitGatewayAttachmentPaths} id={attachment.attachmentId} />
  ),
  sortingField: 'attachmentId',
  isRowHeader: true,
};

/** What is attached and how, in the list and on the tab of a transit gateway. */
export const ATTACHMENT_COLUMNS: AttachmentColumn[] = [
  {
    id: 'resourceType',
    header: 'Resource type',
    cell: formatAttachedResourceType,
    sortingField: 'resourceType',
  },
  {
    id: 'resourceId',
    header: 'Resource ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (attachment) => <AttachedResourceLink resource={attachment} />,
    sortingField: 'resourceId',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: (attachment) => <VpcStateIndicator state={attachment.state} />,
    sortingField: 'state',
  },
  {
    id: 'associationRouteTableId',
    header: 'Association route table ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (attachment) => (
      <ResourceLink paths={transitGatewayRouteTablePaths} id={attachment.associationRouteTableId} />
    ),
    sortingField: 'associationRouteTableId',
  },
  {
    id: 'associationState',
    header: 'Association state',
    minWidth: COLUMN_WIDTHS.state,
    cell: (attachment) => <VpcStateIndicator state={attachment.associationState} />,
    sortingField: 'associationState',
  },
];
