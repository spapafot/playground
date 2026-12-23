import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { AMAZON_SIDE_ASN_ERROR, parseAmazonSideAsn } from '../components/amazon-side-asn';
import { CidrListEditor } from '../components/CidrListEditor';
import { OptionCheckboxes } from '../components/OptionCheckboxes';
import {
  DESCRIPTION_ERROR,
  MAX_CIDR_BLOCKS,
  MAX_DESCRIPTION_LENGTH,
  TRANSIT_GATEWAY_OPTIONS,
  type TransitGatewayDraft,
  validateTransitGatewayCidrs,
} from './transit-gateway-form';

interface TransitGatewayFieldsProps {
  draft: TransitGatewayDraft;
  showErrors: boolean;
  onChange: (changes: Partial<TransitGatewayDraft>) => void;
}

export function DescriptionField({ draft, showErrors, onChange }: TransitGatewayFieldsProps) {
  const isTooLong = draft.description.length > MAX_DESCRIPTION_LENGTH;
  return (
    <FormField
      label="Description - optional"
      errorText={showErrors && isTooLong ? DESCRIPTION_ERROR : undefined}
    >
      <Input
        value={draft.description}
        onChange={({ detail }) => onChange({ description: detail.value })}
      />
    </FormField>
  );
}

interface TransitGatewaySectionsProps extends TransitGatewayFieldsProps {
  /** Whether an empty ASN stands for Amazon's default one. */
  isAsnOptional: boolean;
  /** Fields that only one of the pages has, under the options. */
  children?: ReactNode;
}

/** "Configure the transit gateway" and its CIDR blocks, on the create and the modify page. */
export function TransitGatewaySections({
  draft,
  showErrors,
  onChange,
  isAsnOptional,
  children,
}: TransitGatewaySectionsProps) {
  const { amazonSideAsn, options, cidrBlocks } = draft;
  const isAsnValid =
    parseAmazonSideAsn(amazonSideAsn) !== null || (isAsnOptional && amazonSideAsn.trim() === '');
  const asnLabel = 'Amazon side Autonomous System Number (ASN)';
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Configure the transit gateway</Header>}>
        <SpaceBetween size="l">
          <FormField
            label={isAsnOptional ? `${asnLabel} - optional` : asnLabel}
            description="A private ASN, from 64512 to 65534 or from 4200000000 to 4294967294."
            errorText={showErrors && !isAsnValid ? AMAZON_SIDE_ASN_ERROR : undefined}
          >
            <Input
              value={amazonSideAsn}
              placeholder="64512"
              onChange={({ detail }) => onChange({ amazonSideAsn: detail.value })}
            />
          </FormField>
          <OptionCheckboxes
            options={TRANSIT_GATEWAY_OPTIONS}
            values={options}
            onChange={(key, isEnabled) => onChange({ options: { ...options, [key]: isEnabled } })}
          />
          {children}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Addresses that the transit gateway can use itself. An IPv4 block is /24 or larger, an IPv6 block /64 or larger."
          >
            Transit gateway CIDR blocks - optional
          </Header>
        }
      >
        <CidrListEditor
          label="CIDR"
          itemLabel="CIDR"
          cidrs={cidrBlocks}
          errors={showErrors ? validateTransitGatewayCidrs(cidrBlocks) : undefined}
          maxCount={MAX_CIDR_BLOCKS}
          placeholder="10.99.0.0/24"
          addButtonText="Add CIDR"
          fullText="The transit gateway has its maximum number of CIDR blocks."
          emptyText="No CIDR blocks."
          onChange={(blocks) => onChange({ cidrBlocks: blocks })}
        />
      </Container>
    </SpaceBetween>
  );
}
