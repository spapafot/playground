import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatDetailDate, MISSING_VALUE } from '../../ec2/ec2-format';
import { DetailsContainer } from '../components/DetailsContainer';
import { DetailTabs } from '../components/DetailTabs';
import { ResourceLink, SubnetLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatEnabled } from '../vpc-format';
import {
  transitGatewayAttachmentPaths,
  transitGatewayPaths,
  transitGatewayRouteTablePaths,
} from '../vpc-paths';
import { AttachedResourceLink, formatAttachedResourceType } from './attached-resource';
import { getTagsDisabledReason, useAttachmentActions } from './attachment-actions';
import { ATTACHMENT_OPTIONS } from './attachment-form';
import type { TransitGatewayAttachmentDetail } from './attachments-api';
import { useTransitGatewayAttachment } from './attachments-queries';

const ID_LABEL = 'Transit gateway attachment ID';

function SubnetLinks({ subnetIds }: { subnetIds: readonly string[] }) {
  if (subnetIds.length === 0) return <>{MISSING_VALUE}</>;
  return (
    <SpaceBetween size="xxs">
      {subnetIds.map((subnetId) => (
        <SubnetLink key={subnetId} subnetId={subnetId} />
      ))}
    </SpaceBetween>
  );
}

function AttachmentDetails({ attachment }: { attachment: TransitGatewayAttachmentDetail }) {
  const { attachmentId: id, vpcSettings } = attachment;
  return (
    <SpaceBetween size="l">
      <DetailsContainer
        items={[
          { label: ID_LABEL, value: <CopyableValue label={ID_LABEL} value={id} /> },
          { label: 'State', value: <VpcStateIndicator state={attachment.state} /> },
          {
            label: 'Transit gateway ID',
            value: <ResourceLink paths={transitGatewayPaths} id={attachment.transitGatewayId} />,
          },
          { label: 'Resource type', value: formatAttachedResourceType(attachment) },
          { label: 'Resource ID', value: <AttachedResourceLink resource={attachment} /> },
          {
            label: 'Association route table ID',
            value: (
              <ResourceLink
                paths={transitGatewayRouteTablePaths}
                id={attachment.associationRouteTableId}
              />
            ),
          },
          {
            label: 'Association state',
            value: <VpcStateIndicator state={attachment.associationState} />,
          },
          ...(vpcSettings
            ? [
                ...ATTACHMENT_OPTIONS.map(({ key, label }) => ({
                  label,
                  value: formatEnabled(vpcSettings[key]),
                })),
                { label: 'Subnet IDs', value: <SubnetLinks subnetIds={vpcSettings.subnetIds} /> },
              ]
            : []),
          { label: 'Creation time', value: formatDetailDate(attachment.creationTime) },
        ]}
      />
      <DetailTabs
        ariaLabel="Transit gateway attachment details tabs"
        tabs={[
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTab
                resourceId={id}
                tags={attachment.tags}
                invalidates={['transit-gateway-attachments']}
                disabledReason={getTagsDisabledReason(attachment)}
              />
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function AttachmentDetailPage() {
  const { transitGatewayAttachmentId = '' } = useParams();
  const navigate = useNavigate();
  const attachment = useTransitGatewayAttachment(transitGatewayAttachmentId);
  const actions = useAttachmentActions(() => navigate(transitGatewayAttachmentPaths.list));
  return (
    <ResourceDetailLayout
      id={transitGatewayAttachmentId}
      resourceType="transit gateway attachment"
      query={attachment}
      listHref={transitGatewayAttachmentPaths.list}
      listTitle="Transit gateway attachments"
      actions={<ResourceActions resource={attachment.data} actions={actions} />}
    >
      {(loadedAttachment) => <AttachmentDetails attachment={loadedAttachment} />}
    </ResourceDetailLayout>
  );
}
