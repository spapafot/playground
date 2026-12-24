import Button from '@cloudscape-design/components/button';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../../ec2/ec2-format';
import { BlocksTable } from '../components/BlocksTable';
import { getNotAvailableReason } from '../components/gone-resource';
import type { TransitGatewaySummary } from '../transit-gateways/transit-gateways-api';
import { transitGatewayAttachmentPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import { ATTACHMENT_COLUMNS, ATTACHMENT_ID_COLUMN } from './attachment-columns';
import { useTransitGatewayAttachments } from './attachments-queries';

/** The "Attachments" tab of a transit gateway. */
export function GatewayAttachmentsTab({ gateway }: { gateway: TransitGatewaySummary }) {
  const { transitGatewayId } = gateway;
  const navigate = useNavigate();
  const { data = [], error, isPending, refetch } = useTransitGatewayAttachments();
  const disabledReason = getNotAvailableReason(gateway);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="transit gateway attachments"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <BlocksTable
      title="Attachments"
      blocks={data.filter((attachment) => attachment.transitGatewayId === transitGatewayId)}
      columns={[
        { id: 'name', header: 'Name', cell: (attachment) => formatValue(attachment.name) },
        ATTACHMENT_ID_COLUMN,
        ...ATTACHMENT_COLUMNS,
      ]}
      getKey={(attachment) => attachment.attachmentId}
      loading={isPending}
      emptyTitle="No attachments"
      emptyDescription="Attach a VPC to send its traffic through this transit gateway."
      actions={
        <Button
          disabled={disabledReason !== undefined}
          disabledReason={disabledReason}
          onClick={() =>
            navigate(
              transitGatewayAttachmentPaths.create({
                [VPC_SEARCH_PARAMS.transitGatewayId]: transitGatewayId,
              }),
            )
          }
        >
          Create transit gateway attachment
        </Button>
      }
    />
  );
}
