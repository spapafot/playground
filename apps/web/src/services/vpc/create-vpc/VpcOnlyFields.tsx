import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { CIDR_SIZE_ERROR } from '../components/cidr';
import type { EncryptionControlChoice, Tenancy } from './create-vpc-api';
import { toEncryptionChoice, type VpcOnlyErrors, type VpcOnlyValues } from './create-vpc-form';

export const TENANCY_OPTIONS: Array<{ value: Tenancy; label: string }> = [
  { value: 'default', label: 'Default' },
  { value: 'dedicated', label: 'Dedicated' },
];

export const ENCRYPTION_LABEL = 'VPC encryption control ($)';
export const ENCRYPTION_DESCRIPTION =
  'Monitor mode provides visibility into encryption status without blocking traffic. Enforce mode prevents unencrypted traffic. Additional charges apply';

const ENCRYPTION_TILES: Array<{
  value: EncryptionControlChoice;
  label: string;
  description?: string;
}> = [
  { value: 'none', label: 'None' },
  {
    value: 'monitor',
    label: 'Monitor mode',
    description:
      'See which resources in your VPC are unencrypted but allow the creation of unencrypted resources.',
  },
  {
    value: 'enforce',
    label: 'Enforce mode',
    description:
      'Requires all resources, except exclusions, in your VPC to be encryption-capable and blocks creation of unencrypted resources.',
  },
];

interface VpcOnlyFieldsProps {
  /** The "Resources to create" tiles, the first field of "VPC settings". */
  resourcesField: ReactNode;
  values: VpcOnlyValues;
  errors: VpcOnlyErrors | null;
  onChange: (changes: Partial<VpcOnlyValues>) => void;
}

/** "VPC only" (04), without the IPAM choices Playground cannot offer. */
export function VpcOnlyFields({ resourcesField, values, errors, onChange }: VpcOnlyFieldsProps) {
  const remainingTags = (count: number) => `You can add ${count} more tags`;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">VPC settings</Header>}>
        <SpaceBetween size="l">
          {resourcesField}
          <FormField
            label={
              <>
                Name tag - <i>optional</i>
              </>
            }
            description="Creates a tag with a key of 'Name' and a value that you specify."
            errorText={errors?.name}
          >
            <Input
              value={values.name}
              placeholder="my-vpc-01"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField label="IPv4 CIDR block" info={<InfoLink topic="IPv4 CIDR block" />}>
            <RadioGroup
              value="manual"
              items={[{ value: 'manual', label: 'IPv4 CIDR manual input' }]}
            />
          </FormField>
          <FormField
            label="IPv4 CIDR"
            constraintText={CIDR_SIZE_ERROR}
            errorText={errors?.cidrBlock}
          >
            <Input
              value={values.cidrBlock}
              placeholder="10.0.0.0/24"
              onChange={({ detail }) => onChange({ cidrBlock: detail.value })}
            />
          </FormField>
          <FormField label="IPv6 CIDR block" info={<InfoLink topic="IPv6 CIDR block" />}>
            <RadioGroup
              value={values.ipv6}
              onChange={({ detail }) =>
                onChange({ ipv6: detail.value === 'amazon' ? 'amazon' : 'none' })
              }
              items={[
                { value: 'none', label: 'No IPv6 CIDR block' },
                { value: 'amazon', label: 'Amazon-provided IPv6 CIDR block' },
              ]}
            />
          </FormField>
          <FormField label="Tenancy" info={<InfoLink topic="Tenancy" />}>
            <Select
              selectedOption={
                TENANCY_OPTIONS.find((option) => option.value === values.tenancy) ?? null
              }
              options={TENANCY_OPTIONS}
              onChange={({ detail }) =>
                onChange({
                  tenancy: detail.selectedOption.value === 'dedicated' ? 'dedicated' : 'default',
                })
              }
            />
          </FormField>
          <FormField
            label={ENCRYPTION_LABEL}
            info={<InfoLink topic="VPC encryption control" />}
            description={ENCRYPTION_DESCRIPTION}
          >
            <Tiles
              value={values.encryptionControl}
              items={ENCRYPTION_TILES}
              onChange={({ detail }) =>
                onChange({ encryptionControl: toEncryptionChoice(detail.value) })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
          >
            Tags
          </Header>
        }
      >
        <TagsEditor
          tags={values.tags}
          keyErrors={errors?.tags ?? {}}
          addButtonText="Add tag"
          additionalInfo={remainingTags}
          onChange={(tags) => onChange({ tags })}
        />
      </Container>
    </SpaceBetween>
  );
}
