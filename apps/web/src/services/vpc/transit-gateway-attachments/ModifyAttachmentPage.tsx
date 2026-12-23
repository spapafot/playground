import Alert from '@cloudscape-design/components/alert';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EditResourceForm } from '../components/EditResourceForm';
import { toListEdit } from '../components/list-edit';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { transitGatewayAttachmentPaths } from '../vpc-paths';
import {
  toVpcAttachmentDraft,
  toVpcAttachmentSettings,
  type VpcAttachmentDraft,
} from './attachment-form';
import { MODIFY_TITLE } from './attachment-pages';
import type { TransitGatewayAttachmentDetail, VpcAttachmentSettings } from './attachments-api';
import { useTransitGatewayAttachment, useUpdateVpcAttachment } from './attachments-queries';
import { VpcAttachmentSections } from './VpcAttachmentSections';

interface ModifyFormProps {
  attachment: TransitGatewayAttachmentDetail;
  vpcSettings: VpcAttachmentSettings;
}

function ModifyForm({ attachment, vpcSettings }: ModifyFormProps) {
  const { attachmentId: id, resourceId } = attachment;
  const [previousSubnetIds] = useState(vpcSettings.subnetIds);
  const [draft, setDraft] = useState(() => toVpcAttachmentDraft(vpcSettings));
  const update = (changes: Partial<VpcAttachmentDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));
  return (
    <EditResourceForm
      flashId={`vpc-modify-${id}`}
      update={useUpdateVpcAttachment(id)}
      toInput={() => {
        const settings = toVpcAttachmentSettings(draft);
        return (
          settings && {
            ...settings,
            subnetIds: toListEdit(previousSubnetIds, settings.subnetIds),
          }
        );
      }}
      successText={`Transit gateway attachment ${id} was modified.`}
      failureHeader={`Failed to modify ${id}`}
      returnPath={transitGatewayAttachmentPaths.details(id)}
    >
      {(showErrors) => (
        <VpcAttachmentSections
          vpcId={resourceId}
          draft={draft}
          showErrors={showErrors}
          onChange={update}
        />
      )}
    </EditResourceForm>
  );
}

export function ModifyAttachmentPage() {
  const { transitGatewayAttachmentId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={transitGatewayAttachmentId}
      heading={MODIFY_TITLE}
      resourceType="transit gateway attachment"
      query={useTransitGatewayAttachment(transitGatewayAttachmentId)}
      listHref={transitGatewayAttachmentPaths.list}
      listTitle="Transit gateway attachments"
    >
      {(attachment) =>
        attachment.vpcSettings ? (
          <ModifyForm attachment={attachment} vpcSettings={attachment.vpcSettings} />
        ) : (
          <Alert type="info">Only VPC attachments can be modified here.</Alert>
        )
      }
    </ResourceDetailLayout>
  );
}
