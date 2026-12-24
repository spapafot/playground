import type { TableProps } from '@cloudscape-design/components/table';

import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { ResourceLink } from '../components/network-links';
import { VpcResourceList } from '../components/VpcResourceList';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { transitGatewayAttachmentPaths, transitGatewayPaths } from '../vpc-paths';
import { useAttachmentActions } from './attachment-actions';
import { ATTACHMENT_COLUMNS, ATTACHMENT_ID_COLUMN } from './attachment-columns';
import type { TransitGatewayAttachmentSummary } from './attachments-api';
import { useTransitGatewayAttachments } from './attachments-queries';

const COLUMNS: TableProps.ColumnDefinition<TransitGatewayAttachmentSummary>[] = [
  editableNameColumn(),
  ATTACHMENT_ID_COLUMN,
  {
    id: 'transitGatewayId',
    header: 'Transit gateway ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (attachment) => (
      <ResourceLink paths={transitGatewayPaths} id={attachment.transitGatewayId} />
    ),
    sortingField: 'transitGatewayId',
  },
  ...ATTACHMENT_COLUMNS,
];

const vpcIdsOf = (attachment: TransitGatewayAttachmentSummary) => [attachment.resourceId];

export function AttachmentListPage() {
  const { query, notice } = useVpcFilteredQuery(useTransitGatewayAttachments(), vpcIdsOf);
  return (
    <VpcResourceList
      title="Transit gateway attachments"
      resourceType="transit gateway attachment"
      paths={transitGatewayAttachmentPaths}
      query={query}
      description={notice}
      columnDefinitions={COLUMNS}
      inlineEdit={useInlineNameEdit<TransitGatewayAttachmentSummary>(
        'transit-gateway-attachments',
        (attachment) => attachment.attachmentId,
      )}
      getId={(attachment) => attachment.attachmentId}
      getTexts={(attachment) => [
        attachment.name,
        attachment.state,
        attachment.transitGatewayId,
        attachment.resourceId,
        attachment.associationRouteTableId,
      ]}
      actions={useAttachmentActions()}
    />
  );
}
