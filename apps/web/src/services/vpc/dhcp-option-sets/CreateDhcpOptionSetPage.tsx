import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { dhcpOptionSetPaths } from '../vpc-paths';
import {
  AMAZON_PROVIDED_DNS,
  type DhcpOptionSetDraft,
  EMPTY_DHCP_DRAFT,
  hasAnyOption,
  NO_OPTION_ERROR,
  toDhcpOptionSetInput,
  validateDhcpOptionSet,
} from './dhcp-option-set-form';
import { useCreateDhcpOptionSet } from './dhcp-option-sets-queries';

const NODE_TYPE_CONTROL_ID = 'dhcp-netbios-node-type';
const NODE_TYPE_OPTIONS = [
  { value: '', label: 'No node type' },
  { value: '1', label: '1 - Broadcast' },
  { value: '2', label: '2 - Point-to-point' },
  { value: '4', label: '4 - Mixed' },
  { value: '8', label: '8 - Hybrid' },
];

interface TextOption {
  key: Exclude<keyof DhcpOptionSetDraft, 'netbiosNodeType'>;
  label: string;
  description: string;
  placeholder: string;
}

const TEXT_OPTIONS: readonly TextOption[] = [
  {
    key: 'domainName',
    label: 'Domain name',
    description: 'The domain that instances use to complete DNS hostnames.',
    placeholder: 'example.com',
  },
  {
    key: 'domainNameServers',
    label: 'Domain name servers',
    description: `Up to four IP addresses, or ${AMAZON_PROVIDED_DNS}, separated by commas.`,
    placeholder: `172.16.16.16, ${AMAZON_PROVIDED_DNS}`,
  },
  {
    key: 'ipv6PreferredLeaseTime',
    label: 'IPv6 preferred lease time',
    description: 'How often an instance with an IPv6 address renews its lease, in seconds.',
    placeholder: '140',
  },
  {
    key: 'ntpServers',
    label: 'NTP servers',
    description: 'Up to four IP addresses, separated by commas.',
    placeholder: '169.254.169.123',
  },
  {
    key: 'netbiosNameServers',
    label: 'NetBIOS name servers',
    description: 'Up to four IPv4 addresses, separated by commas.',
    placeholder: '192.168.0.4, 192.168.0.5',
  },
];

export function CreateDhcpOptionSetPage() {
  const [draft, setDraft] = useState(EMPTY_DHCP_DRAFT);
  const errors = validateDhcpOptionSet(draft);
  const isValid = hasAnyOption(draft) && Object.values(errors).every((error) => !error);
  const update = (changes: Partial<DhcpOptionSetDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  return (
    <CreateResourceForm
      resourceType="DHCP option set"
      description="A DHCP option set gives the instances of a VPC their network settings, such as the DNS servers."
      paths={dhcpOptionSetPaths}
      namePlaceholder="my-dhcp-option-set-01"
      creation={useCreateDhcpOptionSet()}
      toSettings={() => (isValid ? toDhcpOptionSetInput(draft) : null)}
      getId={(optionSet) => optionSet.dhcpOptionsId}
      renderSections={(showErrors) => (
        <Container
          header={
            <Header variant="h2" description="Enter at least one option.">
              DHCP options
            </Header>
          }
        >
          <SpaceBetween size="l">
            {showErrors && !hasAnyOption(draft) && <Alert type="error">{NO_OPTION_ERROR}</Alert>}
            {TEXT_OPTIONS.map(({ key, label, description, placeholder }) => (
              <FormField
                key={key}
                label={label}
                description={description}
                errorText={showErrors ? errors[key] : undefined}
              >
                <Input
                  value={draft[key]}
                  placeholder={placeholder}
                  onChange={({ detail }) => update({ [key]: detail.value })}
                />
              </FormField>
            ))}
            <FormField
              label="NetBIOS node type"
              description="AWS recommends 2 (point-to-point)."
              controlId={NODE_TYPE_CONTROL_ID}
            >
              <Select
                controlId={NODE_TYPE_CONTROL_ID}
                options={NODE_TYPE_OPTIONS}
                selectedOption={
                  NODE_TYPE_OPTIONS.find((option) => option.value === draft.netbiosNodeType) ?? null
                }
                onChange={({ detail }) =>
                  update({ netbiosNodeType: detail.selectedOption.value ?? '' })
                }
              />
            </FormField>
          </SpaceBetween>
        </Container>
      )}
    />
  );
}
