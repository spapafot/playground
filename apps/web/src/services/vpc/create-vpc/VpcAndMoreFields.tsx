import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import type { AvailabilityZoneSummary } from '../../ec2/shared/ec2-shared-types';
import { CIDR_SIZE_ERROR } from '../components/cidr';
import { CidrBlockField } from '../components/CidrBlockField';
import { formatAvailabilityZone } from '../vpc-format';
import {
  MAX_ADDITIONAL_TAGS,
  selectedZones,
  subnetCidrs,
  subnetKey,
  toEncryptionChoice,
  type VpcAndMoreErrors,
  type VpcAndMoreValues,
} from './create-vpc-form';
import { ENCRYPTION_DESCRIPTION, ENCRYPTION_LABEL, TENANCY_OPTIONS } from './VpcOnlyFields';

const AZ_COUNTS = [1, 2, 3];
const AZ_SELECT_LABELS = [
  'First availability zone',
  'Second availability zone',
  'Third availability zone',
];
const PRIVATE_SUBNETS_PER_AZ = [0, 1, 2];

interface VpcAndMoreFieldsProps {
  resourcesField: ReactNode;
  values: VpcAndMoreValues;
  errors: VpcAndMoreErrors | null;
  zones: readonly AvailabilityZoneSummary[];
  onChange: (changes: Partial<VpcAndMoreValues>) => void;
}

interface SubnetFieldsProps {
  values: VpcAndMoreValues;
  errors: VpcAndMoreErrors | null;
  zoneNames: readonly string[];
  onChange: (changes: Partial<VpcAndMoreValues>) => void;
}

/** "Customize subnets CIDR blocks": one block per subnet, kept inside the VPC block. */
function SubnetCidrFields({ values, errors, zoneNames, onChange }: SubnetFieldsProps) {
  const { publicCidrs, privateCidrs } = subnetCidrs(values);
  const zones = selectedZones(values, zoneNames);
  const zoneAt = (position: number) => zones[position % zones.length] ?? '';
  const setCidr = (key: string, cidrBlock: string) =>
    onChange({ subnetCidrOverrides: { ...values.subnetCidrOverrides, [key]: cidrBlock } });
  const fields = [
    ...publicCidrs.map((cidrBlock, position) => ({
      key: subnetKey('public', position + 1),
      label: `Public subnet CIDR block in ${zoneAt(position)}`,
      cidrBlock,
      error: errors?.publicCidrs[position],
    })),
    ...privateCidrs.map((cidrBlock, position) => ({
      key: subnetKey('private', position + 1),
      label: `Private subnet CIDR block in ${zoneAt(position)}`,
      cidrBlock,
      error: errors?.privateCidrs[position],
    })),
  ];
  if (fields.length === 0) return <Box color="text-body-secondary">No subnets to create.</Box>;
  return (
    <SpaceBetween size="m">
      {fields.map((field) => (
        <CidrBlockField
          key={field.key}
          label={field.label}
          ariaLabel={field.label}
          value={field.cidrBlock}
          within={values.cidrBlock}
          errorText={field.error}
          onChange={(cidrBlock) => setCidr(field.key, cidrBlock)}
        />
      ))}
    </SpaceBetween>
  );
}

/** "VPC and more" (05) in the captured field order, without Regional NAT (501). */
export function VpcAndMoreFields({
  resourcesField,
  values,
  errors,
  zones,
  onChange,
}: VpcAndMoreFieldsProps) {
  const zoneNames = zones.map((zone) => zone.zoneName);
  const zoneOptions: SelectProps.Option[] = zones.map((zone) => ({
    value: zone.zoneName,
    label: formatAvailabilityZone(zone.zoneName, zone.zoneId),
  }));
  const chosenZones = selectedZones(values, zoneNames);
  const publicCount = values.publicSubnetsPerAz * values.azCount;
  // Changing the VPC block or the subnet counts goes back to the default subnet layout
  const resetLayout = { subnetCidrOverrides: {} };

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">VPC settings</Header>}>
        <SpaceBetween size="l">
          {resourcesField}
          <FormField
            label="Name tag auto-generation"
            info={<InfoLink topic="Name tag auto-generation" />}
            description="Enter a value for the Name tag. This value will be used to auto-generate Name tags for all resources in the VPC."
            errorText={errors?.namePrefix}
          >
            <SpaceBetween size="xs">
              <Checkbox
                checked={values.autoGenerateNames}
                onChange={({ detail }) => onChange({ autoGenerateNames: detail.checked })}
              >
                Auto-generate
              </Checkbox>
              <Input
                value={values.namePrefix}
                disabled={!values.autoGenerateNames}
                ariaLabel="Name tag auto-generation value"
                onChange={({ detail }) => onChange({ namePrefix: detail.value })}
              />
            </SpaceBetween>
          </FormField>
          <CidrBlockField
            label="IPv4 CIDR block"
            ariaLabel="IPv4 CIDR block"
            info={<InfoLink topic="IPv4 CIDR block" />}
            description="Determine the starting IP and the size of your VPC using CIDR notation."
            constraintText={CIDR_SIZE_ERROR}
            errorText={errors?.cidrBlock ?? errors?.layout}
            value={values.cidrBlock}
            onChange={(cidrBlock) => onChange({ cidrBlock, ...resetLayout })}
          />
          <FormField label="IPv6 CIDR block" info={<InfoLink topic="IPv6 CIDR block" />}>
            <RadioGroup
              ariaLabel="IPv6 CIDR block"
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
          <ExpandableSection
            headerText={
              <>
                Encryption settings - <i>optional</i>
              </>
            }
          >
            <FormField
              label={ENCRYPTION_LABEL}
              info={<InfoLink topic="VPC encryption control" />}
              description={ENCRYPTION_DESCRIPTION}
            >
              <SegmentedControl
                label={ENCRYPTION_LABEL}
                selectedId={values.encryptionControl}
                options={[
                  { id: 'none', text: 'None' },
                  { id: 'monitor', text: 'Monitor mode' },
                  { id: 'enforce', text: 'Enforce mode' },
                ]}
                onChange={({ detail }) =>
                  onChange({ encryptionControl: toEncryptionChoice(detail.selectedId) })
                }
              />
            </FormField>
          </ExpandableSection>
          <FormField
            label="Number of Availability Zones (AZs)"
            info={<InfoLink topic="Number of Availability Zones" />}
            description="Choose the number of AZs in which to provision subnets. We recommend at least two AZs for high availability."
          >
            <SpaceBetween size="s">
              <SegmentedControl
                label="Number of Availability Zones (AZs)"
                selectedId={String(values.azCount)}
                options={AZ_COUNTS.map((count) => ({
                  id: String(count),
                  text: String(count),
                  disabled: zoneNames.length > 0 && count > zoneNames.length,
                }))}
                onChange={({ detail }) =>
                  onChange({ azCount: Number(detail.selectedId), ...resetLayout })
                }
              />
              <ExpandableSection headerText="Customize AZs">
                <SpaceBetween size="m">
                  {chosenZones.map((zone, index) => (
                    <FormField
                      key={AZ_SELECT_LABELS[index]}
                      label={AZ_SELECT_LABELS[index]}
                      errorText={errors?.zones[index]}
                    >
                      <Select
                        ariaLabel={AZ_SELECT_LABELS[index]}
                        selectedOption={zoneOptions.find((option) => option.value === zone) ?? null}
                        // As in the console, a zone another AZ already uses is not offered
                        options={zoneOptions.filter(
                          (option) =>
                            option.value === zone ||
                            !chosenZones.some(
                              (chosen, chosenIndex) =>
                                chosenIndex !== index && chosen === option.value,
                            ),
                        )}
                        onChange={({ detail }) => {
                          const zoneChoices = [...values.zoneChoices];
                          zoneChoices[index] = detail.selectedOption.value ?? null;
                          onChange({ zoneChoices });
                        }}
                      />
                    </FormField>
                  ))}
                </SpaceBetween>
              </ExpandableSection>
            </SpaceBetween>
          </FormField>
          <FormField
            label="Number of public subnets"
            info={<InfoLink topic="Number of public subnets" />}
            description="The number of public subnets to add to your VPC. Use public subnets for web applications that need to be publicly accessible over the internet."
          >
            <SegmentedControl
              label="Number of public subnets"
              selectedId={String(values.publicSubnetsPerAz)}
              options={[0, 1].map((perAz) => ({
                id: String(perAz),
                text: String(perAz * values.azCount),
              }))}
              onChange={({ detail }) => {
                const publicSubnetsPerAz = Number(detail.selectedId);
                onChange({
                  publicSubnetsPerAz,
                  // NAT gateways sit in the public subnets
                  ...(publicSubnetsPerAz === 0 ? { natGateways: 'none' } : {}),
                  ...resetLayout,
                });
              }}
            />
          </FormField>
          <FormField
            label="Number of private subnets"
            info={<InfoLink topic="Number of private subnets" />}
            description="The number of private subnets to add to your VPC. Use private subnets to secure backend resources that don't need public access."
          >
            <SpaceBetween size="s">
              <SegmentedControl
                label="Number of private subnets"
                selectedId={String(values.privateSubnetsPerAz)}
                options={PRIVATE_SUBNETS_PER_AZ.map((perAz) => ({
                  id: String(perAz),
                  text: String(perAz * values.azCount),
                }))}
                onChange={({ detail }) =>
                  onChange({ privateSubnetsPerAz: Number(detail.selectedId), ...resetLayout })
                }
              />
              <ExpandableSection headerText="Customize subnets CIDR blocks">
                <SubnetCidrFields
                  values={values}
                  errors={errors}
                  zoneNames={zoneNames}
                  onChange={onChange}
                />
              </ExpandableSection>
            </SpaceBetween>
          </FormField>
          <FormField
            label="NAT gateways ($) - updated"
            info={<InfoLink topic="NAT gateways" />}
            description="NAT gateway allows private resources to access the internet from any availability zone within a VPC, providing a single managed internet exit point for the entire region. Additional charges apply."
          >
            <SegmentedControl
              label="NAT gateways ($) - updated"
              selectedId={values.natGateways}
              options={[
                { id: 'none', text: 'None' },
                { id: 'zonal', text: 'Zonal', disabled: publicCount === 0 },
              ]}
              onChange={({ detail }) =>
                onChange({ natGateways: detail.selectedId === 'zonal' ? 'zonal' : 'none' })
              }
            />
          </FormField>
          {values.ipv6 === 'amazon' && values.privateSubnetsPerAz > 0 && (
            <FormField
              label="Egress-only internet gateway"
              info={<InfoLink topic="Egress-only internet gateway" />}
              description="Lets the private subnets start IPv6 connections to the internet, and blocks the connections that start there."
            >
              <SegmentedControl
                label="Egress-only internet gateway"
                selectedId={values.egressOnlyInternetGateway ? 'yes' : 'no'}
                options={[
                  { id: 'no', text: 'No' },
                  { id: 'yes', text: 'Yes' },
                ]}
                onChange={({ detail }) =>
                  onChange({ egressOnlyInternetGateway: detail.selectedId === 'yes' })
                }
              />
            </FormField>
          )}
          <FormField
            label="VPC endpoints"
            info={<InfoLink topic="VPC endpoints" />}
            description="Endpoints can help reduce NAT gateway charges and improve security by accessing S3 directly from the VPC. By default, full access policy is used. You can customize this policy at any time."
          >
            <SegmentedControl
              label="VPC endpoints"
              selectedId={values.vpcEndpoints}
              options={[
                { id: 'none', text: 'None' },
                { id: 's3-gateway', text: 'S3 Gateway' },
              ]}
              onChange={({ detail }) =>
                onChange({
                  vpcEndpoints: detail.selectedId === 's3-gateway' ? 's3-gateway' : 'none',
                })
              }
            />
          </FormField>
          <FormField label="DNS options" info={<InfoLink topic="DNS options" />}>
            <SpaceBetween size="xxs">
              <Checkbox
                checked={values.dnsResolution && values.dnsHostnames}
                disabled={!values.dnsResolution}
                onChange={({ detail }) => onChange({ dnsHostnames: detail.checked })}
              >
                Enable DNS hostnames
              </Checkbox>
              <Checkbox
                checked={values.dnsResolution}
                onChange={({ detail }) =>
                  onChange({
                    dnsResolution: detail.checked,
                    // DNS hostnames need DNS resolution
                    ...(detail.checked ? {} : { dnsHostnames: false }),
                  })
                }
              >
                Enable DNS resolution
              </Checkbox>
            </SpaceBetween>
          </FormField>
          <ExpandableSection headerText="Additional tags">
            <SpaceBetween size="s">
              <Box color="text-body-secondary">
                Add tags to the VPC and all resources within the VPC. Do not set the Name tag here.
                Set the Name tag under Name tag auto-generation above or directly in the visualizer.
              </Box>
              <TagsEditor
                tags={values.tags}
                maxTags={MAX_ADDITIONAL_TAGS}
                keyErrors={errors?.tags ?? {}}
                onChange={(tags) => onChange({ tags })}
              />
            </SpaceBetween>
          </ExpandableSection>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
