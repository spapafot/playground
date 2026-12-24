import Alert from '@cloudscape-design/components/alert';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedValues, orUnchanged } from '../components/changed-values';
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
import { useMissingIpv6Block } from './use-missing-ipv6-block';
import { VpcAttachmentSections } from './VpcAttachmentSections';

interface ModifyFormProps {
  attachment: TransitGatewayAttachmentDetail;
  vpcSettings: VpcAttachmentSettings;
}

function ModifyForm({ attachment, vpcSettings }: ModifyFormProps) {
  const { attachmentId: id, resourceId } = attachment;
  const [opened] = useState(vpcSettings);
  const [draft, setDraft] = useState(() => toVpcAttachmentDraft(opened));
  const update = (changes: Partial<VpcAttachmentDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  // An attachment that has the support already keeps it
  const isMissingIpv6Block = useMissingIpv6Block(
    resourceId,
    draft.options.ipv6Support && !opened.ipv6Support,
  );

  function toInput() {
    if (isMissingIpv6Block) return null;
    const settings = toVpcAttachmentSettings(draft);
    if (!settings) return null;
    const { subnetIds, ...options } = changedValues(opened, settings);
    return orUnchanged({
      ...options,
      ...(subnetIds && { subnetIds: toListEdit(opened.subnetIds, subnetIds) }),
    });
  }

  return (
    <EditResourceForm
      flashId={`vpc-modify-${id}`}
      update={useUpdateVpcAttachment(id)}
      toInput={toInput}
      successText={`Transit gateway attachment ${id} was modified.`}
      failureHeader={`Failed to modify ${id}`}
      returnPath={transitGatewayAttachmentPaths.details(id)}
    >
      {(showErrors) => (
        <VpcAttachmentSections
          vpcId={resourceId}
          draft={draft}
          showErrors={showErrors}
          isMissingIpv6Block={isMissingIpv6Block}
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
