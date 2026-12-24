import type { ReactNode } from 'react';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionalLabel } from '../components/OptionalLabel';
import { type CustomerGatewayDraft, validateCustomerGateway } from './customer-gateway-form';

interface TextField {
  key: keyof CustomerGatewayDraft;
  label: ReactNode;
  description: string;
  placeholder: string;
}

const FIELDS: readonly TextField[] = [
  {
    key: 'bgpAsn',
    label: 'BGP ASN',
    description: 'The Autonomous System Number of your device. Keep 65000 for static routing.',
    placeholder: '65000',
  },
  {
    key: 'ipAddress',
    label: 'IP address',
    description:
      'The static address of the outside interface of your device. It can stay empty when the device uses a certificate.',
    placeholder: '203.0.113.10',
  },
  {
    key: 'certificateArn',
    label: <OptionalLabel text="Certificate ARN" />,
    description: 'The ACM certificate your device authenticates with, instead of a pre-shared key.',
    placeholder: 'arn:aws:acm:us-east-1:000000000000:certificate/example',
  },
  {
    key: 'deviceName',
    label: <OptionalLabel text="Device" />,
    description: 'A name for the device.',
    placeholder: 'office-router',
  },
];

interface CustomerGatewayFieldsProps {
  draft: CustomerGatewayDraft;
  showErrors: boolean;
  onChange: (draft: CustomerGatewayDraft) => void;
}

/** The settings of a new customer gateway, on its own page and in Create VPN connection. */
export function CustomerGatewayFields({ draft, showErrors, onChange }: CustomerGatewayFieldsProps) {
  const errors = validateCustomerGateway(draft);
  return (
    <SpaceBetween size="l">
      {FIELDS.map(({ key, label, description, placeholder }) => (
        <FormField
          key={key}
          label={label}
          description={description}
          errorText={showErrors ? errors[key] : undefined}
        >
          <Input
            value={draft[key]}
            placeholder={placeholder}
            onChange={({ detail }) => onChange({ ...draft, [key]: detail.value })}
          />
        </FormField>
      ))}
    </SpaceBetween>
  );
}
