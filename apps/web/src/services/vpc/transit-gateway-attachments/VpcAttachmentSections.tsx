import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionCheckboxes } from '../components/OptionCheckboxes';
import { ZoneSubnetsTable } from '../endpoints/ZoneSubnetsTable';
import { ATTACHMENT_OPTIONS, type VpcAttachmentDraft } from './attachment-form';

interface VpcAttachmentSectionsProps {
  vpcId: string | null;
  draft: VpcAttachmentDraft;
  showErrors: boolean;
  /** The VPC has no IPv6 block, which IPv6 support needs. */
  isMissingIpv6Block: boolean;
  onChange: (changes: Partial<VpcAttachmentDraft>) => void;
}

/** The options and the subnets of a VPC attachment, on the create and the modify page. */
export function VpcAttachmentSections({
  vpcId,
  draft,
  showErrors,
  isMissingIpv6Block,
  onChange,
}: VpcAttachmentSectionsProps) {
  const { options, subnets } = draft;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">VPC attachment options</Header>}>
        <FormField
          stretch
          errorText={
            showErrors && isMissingIpv6Block
              ? 'The VPC has no IPv6 CIDR block. Add one to the VPC, or clear IPv6 support.'
              : undefined
          }
        >
          <OptionCheckboxes
            options={ATTACHMENT_OPTIONS}
            values={options}
            onChange={(key, isEnabled) => onChange({ options: { ...options, [key]: isEnabled } })}
          />
        </FormField>
      </Container>
      <ZoneSubnetsTable
        vpcId={vpcId}
        choices={subnets}
        description="The transit gateway gets a network interface in each of these subnets, one per Availability Zone, and reaches the resources of these zones."
        errorText={showErrors && subnets.length === 0 ? 'Select at least one subnet.' : undefined}
        onChange={(choices) => onChange({ subnets: choices })}
      />
    </SpaceBetween>
  );
}
