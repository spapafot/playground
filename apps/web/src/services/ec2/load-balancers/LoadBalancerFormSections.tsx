import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tiles from '@cloudscape-design/components/tiles';
import { useEffect, useRef, type ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { MAX_TAG_COUNT, validateTags, type TagDraft } from '../../../utils/tags';
import { SecurityGroupMultiselect } from '../components/SecurityGroupMultiselect';
import { toSubnetOption } from '../components/SubnetSelect';
import { VpcSelect } from '../components/VpcSelect';
import { ec2Paths } from '../ec2-paths';
import {
  useAvailabilityZones,
  useSecurityGroupOptions,
  useSubnets,
} from '../shared/network-queries';
import type { LoadBalancerScheme } from './load-balancer-types';

export const MAX_NAME_LENGTH = 32;
const NAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/;
const DEFAULT_SECURITY_GROUP_NAME = 'default';
const INTERNET_FACING_POINTS = [
  'Serves internet-facing traffic.',
  'Has public IP addresses.',
  'DNS name resolves to public IPs.',
  'Requires a public subnet.',
];
const INTERNAL_POINTS = [
  'Serves internal traffic.',
  'Has private IP addresses.',
  'DNS name resolves to private IPs.',
];

export function validateElbName(name: string, resource = 'load balancer'): string | undefined {
  if (!name) return `Enter a ${resource} name.`;
  if (name.length > MAX_NAME_LENGTH)
    return `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  return NAME_PATTERN.test(name)
    ? undefined
    : "Use only a-z, A-Z, 0-9 and hyphens, and don't begin or end with a hyphen.";
}

export function nameConstraint(name: string): string {
  return `Accepts: a-z, A-Z, 0-9, and hyphen (-). Can't begin or end with hyphen. 1-32 total characters; Count: ${name.length}/${MAX_NAME_LENGTH}`;
}

/** The collapsed "How ... work" list under a create form's title. */
export function HowItWorks({ title, steps }: { title: string; steps: readonly string[] }) {
  return (
    <ExpandableSection variant="container" headerText={title}>
      <ol>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </ExpandableSection>
  );
}

export function LoadBalancerNameField({
  value,
  onChange,
  errorText,
}: {
  value: string;
  onChange: (value: string) => void;
  errorText?: string;
}) {
  return (
    <FormField
      label="Load balancer name"
      controlId="load-balancer-name"
      description="Name must be unique within your AWS account and can't be changed after the load balancer is created."
      constraintText={nameConstraint(value)}
      errorText={errorText}
    >
      <Input
        controlId="load-balancer-name"
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

/** The console lists a scheme tile's points as bullets. */
function BulletList({ items }: { items: readonly string[] }) {
  return (
    <ul style={{ margin: 0, paddingInlineStart: '1.25em' }}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function SchemeField({
  value,
  onChange,
  internalNote,
}: {
  value: LoadBalancerScheme;
  onChange: (value: LoadBalancerScheme) => void;
  /** The Application form adds a line about the IP address types to "Internal". */
  internalNote?: string;
}) {
  return (
    <FormField
      label="Scheme"
      info={<InfoLink topic="Scheme" />}
      description="Scheme can't be changed after the load balancer is created."
      stretch
    >
      <Tiles
        ariaLabel="Scheme"
        value={value}
        onChange={({ detail }) => onChange(detail.value as LoadBalancerScheme)}
        items={[
          {
            value: 'internet-facing',
            label: 'Internet-facing',
            description: <BulletList items={INTERNET_FACING_POINTS} />,
          },
          {
            value: 'internal',
            label: 'Internal',
            description: (
              <BulletList
                items={internalNote ? [...INTERNAL_POINTS, internalNote] : INTERNAL_POINTS}
              />
            ),
          },
        ]}
      />
    </FormField>
  );
}

export function IpAddressTypeField({ description }: { description: string }) {
  return (
    <FormField
      label="Load balancer IP address type"
      info={<InfoLink topic="Load balancer IP address type" />}
      description={description}
    >
      <RadioGroup
        ariaLabel="Load balancer IP address type"
        value="ipv4"
        items={[{ value: 'ipv4', label: 'IPv4', description: 'Includes only IPv4 addresses.' }]}
      />
    </FormField>
  );
}

/** Zone name -> chosen subnet ID; a zone is selected while it has an entry. */
export type ZoneSubnets = Readonly<Record<string, string | null>>;

export function validateZones(zones: ZoneSubnets, minZones: number): string | undefined {
  const entries = Object.values(zones);
  if (entries.length < minZones) {
    return minZones > 1
      ? `Select at least ${minZones === 2 ? 'two' : minZones} Availability Zones.`
      : 'Select at least one Availability Zone.';
  }
  return entries.some((subnetId) => !subnetId) ? 'Choose a subnet.' : undefined;
}

interface NetworkMappingSectionProps {
  description: string;
  vpcDescription: ReactNode;
  zonesDescription: string;
  vpcId: string | null;
  onVpcChange: (vpcId: string) => void;
  zones: ZoneSubnets;
  onZonesChange: (zones: ZoneSubnets) => void;
  zonesError?: string;
}

/** VPC, then one checkbox per Availability Zone with a subnet select under a checked zone. */
export function NetworkMappingSection({
  description,
  vpcDescription,
  zonesDescription,
  vpcId,
  onVpcChange,
  zones,
  onZonesChange,
  zonesError,
}: NetworkMappingSectionProps) {
  const availabilityZones = useAvailabilityZones();
  const subnets = useSubnets(vpcId ?? undefined);
  // Until the VPC and its subnets load, every zone would look as if it had no subnet
  const isLoading = !vpcId || subnets.isPending || availabilityZones.isPending;
  const subnetsOf = (zoneName: string) =>
    (subnets.data ?? []).filter((subnet) => subnet.availabilityZone === zoneName);

  function toggleZone(zoneName: string, checked: boolean): void {
    const others = Object.entries(zones).filter(([name]) => name !== zoneName);
    const added = checked ? [[zoneName, subnetsOf(zoneName)[0]?.subnetId ?? null] as const] : [];
    onZonesChange(Object.fromEntries([...others, ...added]));
  }

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Network mapping" />} description={description}>
          Network mapping
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="VPC"
          info={<InfoLink topic="VPC" />}
          controlId="load-balancer-vpc"
          description={vpcDescription}
        >
          <VpcSelect
            controlId="load-balancer-vpc"
            selectedVpcId={vpcId}
            selectDefault
            onChange={(next) => {
              onVpcChange(next);
              onZonesChange({});
            }}
          />
        </FormField>
        <FormField
          label="Availability Zones and subnets"
          info={<InfoLink topic="Availability Zones and subnets" />}
          description={zonesDescription}
          errorText={zonesError}
          stretch
        >
          {isLoading ? (
            <StatusIndicator type="loading">Loading Availability Zones</StatusIndicator>
          ) : (
            <SpaceBetween size="m">
              {(availabilityZones.data ?? []).map((zone) => {
                const zoneSubnets = subnetsOf(zone.zoneName);
                const checked = zone.zoneName in zones;
                const options = zoneSubnets.map(toSubnetOption);
                const controlId = `subnet-${zone.zoneName}`;
                return (
                  <SpaceBetween key={zone.zoneName} size="xs">
                    <Checkbox
                      checked={checked}
                      disabled={zoneSubnets.length === 0}
                      description={zoneSubnets.length === 0 ? 'No subnets in this zone' : undefined}
                      onChange={({ detail }) => toggleZone(zone.zoneName, detail.checked)}
                    >
                      <Box variant="span" fontWeight="bold">
                        {zone.zoneId ? `${zone.zoneName} (${zone.zoneId})` : zone.zoneName}
                      </Box>
                    </Checkbox>
                    {checked && (
                      <FormField label="Subnet" controlId={controlId}>
                        <Select
                          controlId={controlId}
                          options={options}
                          selectedOption={
                            options.find((option) => option.value === zones[zone.zoneName]) ?? null
                          }
                          placeholder="Select a subnet"
                          onChange={({ detail }) =>
                            onZonesChange({
                              ...zones,
                              [zone.zoneName]: detail.selectedOption.value ?? null,
                            })
                          }
                        />
                      </FormField>
                    )}
                  </SpaceBetween>
                );
              })}
            </SpaceBetween>
          )}
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

/** Selects the VPC's "default" security group once per VPC, as the console's forms open. */
export function useDefaultSecurityGroup(
  vpcId: string | null,
  onSelect: (groupIds: string[]) => void,
): void {
  const groups = useSecurityGroupOptions(vpcId ?? undefined);
  const appliedFor = useRef<string | null>(null);
  const defaultGroupId = groups.data?.find(
    (group) => group.groupName === DEFAULT_SECURITY_GROUP_NAME,
  )?.groupId;

  useEffect(() => {
    if (!vpcId || appliedFor.current === vpcId || !groups.data) return;
    appliedFor.current = vpcId;
    onSelect(defaultGroupId ? [defaultGroupId] : []);
  }, [vpcId, groups.data, defaultGroupId, onSelect]);
}

export function SecurityGroupsSection({
  label,
  description,
  fieldDescription,
  vpcId,
  groupIds,
  onChange,
  errorText,
}: {
  label: ReactNode;
  description: string;
  fieldDescription?: string;
  vpcId: string | null;
  groupIds: readonly string[];
  onChange: (groupIds: string[]) => void;
  errorText?: string;
}) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Security groups" />} description={description}>
          Security groups
        </Header>
      }
    >
      <FormField
        label={label}
        controlId="load-balancer-security-groups"
        description={fieldDescription}
        errorText={errorText}
        secondaryControl={
          <Link href={ec2Paths.createSecurityGroup} external>
            Create security group
          </Link>
        }
      >
        <SecurityGroupMultiselect
          controlId="load-balancer-security-groups"
          vpcId={vpcId ?? undefined}
          selectedGroupIds={groupIds}
          onChange={onChange}
        />
      </FormField>
    </Container>
  );
}

export function LoadBalancerTagsSection({
  tags,
  onChange,
  showErrors,
  description = "Consider adding tags to your load balancer. Tags enable you to categorize your AWS resources so you can more easily manage them. The 'Key' is required, but 'Value' is optional. For example, you can have Key = production-webserver, or Key = webserver, and Value = production.",
  title = 'Load balancer tags',
  empty = 'No tags associated with this load balancer.',
}: {
  tags: TagDraft[];
  onChange: (tags: TagDraft[]) => void;
  showErrors: boolean;
  description?: string;
  title?: string;
  empty?: string;
}) {
  return (
    <Container
      header={
        <Header variant="h2" description={description}>
          {title} - <i>optional</i>
        </Header>
      }
    >
      <TagsEditor
        tags={tags}
        onChange={onChange}
        keyErrors={showErrors ? validateTags(tags) : {}}
        empty={empty}
        additionalInfo={(remaining) =>
          remaining === MAX_TAG_COUNT
            ? `You can add up to ${MAX_TAG_COUNT} tags.`
            : `You can add up to ${remaining} more tags.`
        }
      />
    </Container>
  );
}

export interface SummaryColumn {
  title: string;
  lines: readonly ReactNode[];
}

/** "Summary": one column per section with the captured "Label: value" lines. */
export function SummarySection({
  columns,
  attributesNote = 'Certain default attributes will be applied to your load balancer. You can view and edit them after creating the load balancer.',
}: {
  columns: readonly SummaryColumn[];
  attributesNote?: string | null;
}) {
  return (
    <Container
      header={
        <Header variant="h2" description="Review and confirm your configurations.">
          Summary
        </Header>
      }
    >
      <ColumnLayout columns={Math.min(columns.length, 4)} variant="text-grid">
        {columns.map((column) => (
          <SpaceBetween key={column.title} size="xxs">
            <Box variant="awsui-key-label">{column.title}</Box>
            {column.lines.map((line, index) => (
              <Box key={index}>{line}</Box>
            ))}
          </SpaceBetween>
        ))}
        {attributesNote && (
          <SpaceBetween size="xxs">
            <Box variant="awsui-key-label">Attributes</Box>
            <Box>{attributesNote}</Box>
          </SpaceBetween>
        )}
      </ColumnLayout>
    </Container>
  );
}

export function tagLines(tags: readonly TagDraft[]): string[] {
  const valid = tags.filter((tag) => tag.key.trim());
  return valid.length === 0 ? ['-'] : valid.map((tag) => `${tag.key.trim()}: ${tag.value}`);
}

export function zoneLines(zones: ZoneSubnets): string[] {
  const entries = Object.entries(zones).sort(([left], [right]) => left.localeCompare(right));
  return entries.length === 0
    ? ['Availability Zones and subnets: -']
    : entries.map(([zone, subnetId]) => `${zone}: ${subnetId ?? '-'}`);
}
