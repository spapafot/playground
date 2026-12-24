import FormField from '@cloudscape-design/components/form-field';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { VpcField } from '../components/VpcField';
import { TransitGatewayField } from '../transit-gateways/TransitGatewayField';
import { transitGatewayAttachmentPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import {
  NEW_VPC_ATTACHMENT,
  toVpcAttachmentSettings,
  type VpcAttachmentDraft,
} from './attachment-form';
import { useCreateVpcAttachment } from './attachments-queries';
import { useMissingIpv6Block } from './use-missing-ipv6-block';
import { VpcAttachmentSections } from './VpcAttachmentSections';

export function CreateAttachmentPage() {
  const [searchParams] = useSearchParams();
  const [transitGatewayId, setTransitGatewayId] = useState(
    searchParams.get(VPC_SEARCH_PARAMS.transitGatewayId),
  );
  const [vpcId, setVpcId] = useState(searchParams.get(VPC_SEARCH_PARAMS.vpcId));
  const [draft, setDraft] = useState(NEW_VPC_ATTACHMENT);
  const update = (changes: Partial<VpcAttachmentDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  const isMissingIpv6Block = useMissingIpv6Block(vpcId, draft.options.ipv6Support);

  function toSettings() {
    if (isMissingIpv6Block) return null;
    const settings = toVpcAttachmentSettings(draft);
    return settings && transitGatewayId && vpcId ? { ...settings, transitGatewayId, vpcId } : null;
  }

  return (
    <CreateResourceForm
      resourceType="transit gateway attachment"
      description="An attachment connects a VPC to a transit gateway."
      paths={transitGatewayAttachmentPaths}
      namePlaceholder="my-transit-gateway-attachment-01"
      creation={useCreateVpcAttachment()}
      toSettings={toSettings}
      getId={(attachment) => attachment.attachmentId}
      renderSections={(showErrors) => (
        <VpcAttachmentSections
          vpcId={vpcId}
          draft={draft}
          showErrors={showErrors}
          isMissingIpv6Block={isMissingIpv6Block}
          onChange={update}
        />
      )}
    >
      {(showErrors) => [
        <TransitGatewayField
          key="transit-gateway"
          description="Attach the VPC to this transit gateway."
          controlId="attachment-transit-gateway"
          transitGatewayId={transitGatewayId}
          showErrors={showErrors}
          onChange={setTransitGatewayId}
        />,
        <FormField key="type" label="Attachment type">
          VPC
        </FormField>,
        <VpcField
          key="vpc"
          label="VPC ID"
          description="Each VPC can have one attachment per transit gateway."
          controlId="attachment-vpc"
          vpcId={vpcId}
          errorText={showErrors && !vpcId ? 'Select a VPC.' : undefined}
          onChange={(changedVpcId) => {
            setVpcId(changedVpcId);
            update({ subnets: [] });
          }}
        />,
      ]}
    </CreateResourceForm>
  );
}
