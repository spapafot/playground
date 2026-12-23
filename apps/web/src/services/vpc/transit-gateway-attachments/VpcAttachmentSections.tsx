import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionCheckboxes } from '../components/OptionCheckboxes';
import { ZoneSubnetsTable } from '../endpoints/ZoneSubnetsTable';
import { ATTACHMENT_OPTIONS, type VpcAttachmentDraft } from './attachment-form';

interface VpcAttachmentSectionsProps {
  vpcId: string | null;
  draft: VpcAttachmentDraft;
  showErrors: boolean;
  onChange: (changes: Partial<VpcAttachmentDraft>) => void;
}

/** The options and the subnets of a VPC attachment, on the create and the modify page. */
export function VpcAttachmentSections({
  vpcId,
  draft,
  showErrors,
  onChange,
}: VpcAttachmentSectionsProps) {
  const { options, subnets } = draft;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">VPC attachment options</Header>}>
        <OptionCheckboxes
          options={ATTACHMENT_OPTIONS}
          values={options}
          onChange={(key, isEnabled) => onChange({ options: { ...options, [key]: isEnabled } })}
        />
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
