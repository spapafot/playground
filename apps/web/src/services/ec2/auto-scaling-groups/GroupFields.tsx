import Alert from '@cloudscape-design/components/alert';
import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { lookupStatusProps } from '../components/network-select-status';
import { ec2Paths } from '../ec2-paths';
import type { SubnetSummary } from '../shared/ec2-shared-types';
import { useSubnets } from '../shared/network-queries';
import { DEFAULT_VERSION, LATEST_VERSION, resolveVersion } from './asg-format';
import {
  useLaunchTemplateOptions,
  useLaunchTemplateVersions,
  useTargetGroupOptions,
} from './auto-scaling-groups-queries';
import type {
  AutoScalingGroupSummary,
  LaunchTemplateVersionSummary,
  TargetGroupOption,
} from './auto-scaling-groups-types';
import { LaunchTemplateDetails } from './LaunchTemplateDetails';
import { SecondsInput } from './TargetTrackingFields';

const INSTANCE_TARGET_TYPE = 'instance';
const SUBNET_TOKEN_LIMIT = 3;

export function versionOptions(
  versions: readonly LaunchTemplateVersionSummary[],
): SelectProps.Option[] {
  const defaultVersion = resolveVersion(versions, DEFAULT_VERSION);
  const latestVersion = resolveVersion(versions, LATEST_VERSION);
  return [
    { value: DEFAULT_VERSION, label: `Default (${defaultVersion?.versionNumber ?? '-'})` },
    { value: LATEST_VERSION, label: `Latest (${latestVersion?.versionNumber ?? '-'})` },
    ...versions.map((version) => ({
      value: String(version.versionNumber),
      label: String(version.versionNumber),
      description: version.versionDescription ?? undefined,
    })),
  ];
}

/** Says what a new launch template does not change in a group with a mixed instances policy. */
export function MixedInstancesNote({ group }: { group: AutoScalingGroupSummary }) {
  if (!group.mixedInstancesPolicy) return null;
  return (
    <Alert type="info">
      This group uses a mixed instances policy. Only the launch template in the policy changes. The
      instance types, weights and purchase options stay as they are.
    </Alert>
  );
}

interface LaunchTemplateFieldsProps {
  launchTemplateId: string | null;
  /** $Default, $Latest or a version number. */
  version: string;
  errorText?: string;
  versionErrorText?: string;
  onChange: (launchTemplateId: string | null, version: string) => void;
}

/** A launch template, its version and what the version holds. */
export function LaunchTemplateFields({
  launchTemplateId,
  version,
  errorText,
  versionErrorText,
  onChange,
}: LaunchTemplateFieldsProps) {
  const templates = useLaunchTemplateOptions();
  const versions = useLaunchTemplateVersions(launchTemplateId);
  const templateOptions: SelectProps.Option[] = (templates.data ?? []).map((template) => ({
    value: template.launchTemplateId,
    label: template.launchTemplateName ?? template.launchTemplateId,
    description: template.launchTemplateId,
  }));
  const chosenTemplate = templates.data?.find(
    (template) => template.launchTemplateId === launchTemplateId,
  );
  const options = versionOptions(versions.data ?? []);

  return (
    <SpaceBetween size="l">
      <SpaceBetween size="xxs">
        <FormField
          label="Launch template"
          description="Choose a launch template that contains the instance-level settings, such as the Amazon Machine Image (AMI), instance type, key pair, and security groups."
          errorText={errorText}
          secondaryControl={
            <Button
              iconName="refresh"
              ariaLabel="Refresh Launch template"
              formAction="none"
              onClick={() => void templates.refetch()}
            />
          }
        >
          <Select
            placeholder="Select a launch template"
            filteringType="auto"
            empty="No launch templates"
            options={templateOptions}
            invalid={Boolean(errorText)}
            selectedOption={
              templateOptions.find((option) => option.value === launchTemplateId) ?? null
            }
            onChange={({ detail }) =>
              onChange(detail.selectedOption.value ?? null, DEFAULT_VERSION)
            }
            {...lookupStatusProps(templates, 'Loading launch templates')}
          />
        </FormField>
        {/* The console puts the link right under the select */}
        <RouterLink href={ec2Paths.createLaunchTemplate()}>Create a launch template</RouterLink>
      </SpaceBetween>
      {launchTemplateId && (
        <SpaceBetween size="l">
          <FormField label="Version" errorText={versionErrorText}>
            <Select
              placeholder="Select a version"
              options={options}
              statusType={versions.isPending ? 'loading' : 'finished'}
              loadingText="Loading versions"
              selectedOption={options.find((option) => option.value === version) ?? null}
              onChange={({ detail }) =>
                onChange(launchTemplateId, detail.selectedOption.value ?? DEFAULT_VERSION)
              }
            />
          </FormField>
          <LaunchTemplateDetails
            launchTemplateId={launchTemplateId}
            launchTemplateName={chosenTemplate?.launchTemplateName ?? null}
            version={resolveVersion(versions.data, version)}
          />
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

/** "us-east-1a | subnet-0abc", with the name and "<CIDR> Default" for default subnets. */
export function toSubnetZoneOption(subnet: SubnetSummary): MultiselectProps.Option {
  const cidr = [subnet.cidrBlock, subnet.defaultForAz ? 'Default' : null].filter(Boolean);
  return {
    value: subnet.subnetId,
    label: `${subnet.availabilityZone ?? '-'} | ${subnet.subnetId}`,
    labelTag: subnet.name ?? undefined,
    description: cidr.join(' ') || undefined,
  };
}

export function deselectLabel(option: MultiselectProps.Option): string {
  return `Remove ${option.label ?? option.value ?? ''}`;
}

/**
 * The options of the chosen values. A value without an option, such as a deleted subnet, still
 * shows: hidden, a save would send it, or the next change of the field drop it, without a word.
 */
export function chosenOptions(
  options: readonly MultiselectProps.Option[],
  values: readonly string[],
  isLoaded: boolean,
): MultiselectProps.Option[] {
  const known = options.filter((option) => values.includes(option.value ?? ''));
  if (!isLoaded) return known;
  const unknown = values.filter((value) => !options.some((option) => option.value === value));
  return [...known, ...unknown.map((value) => ({ value, label: value }))];
}

function selectedValues(options: readonly MultiselectProps.Option[]): string[] {
  return options.flatMap((option) => (option.value ? [option.value] : []));
}

interface SubnetZonesFieldProps {
  vpcId: string | null;
  subnetIds: readonly string[];
  errorText?: string;
  onChange: (subnetIds: string[]) => void;
}

export function SubnetZonesField({ vpcId, subnetIds, errorText, onChange }: SubnetZonesFieldProps) {
  const subnets = useSubnets(vpcId ?? undefined);
  const options = vpcId ? (subnets.data ?? []).map(toSubnetZoneOption) : [];
  return (
    <FormField
      label="Availability Zones and subnets"
      description="Define which Availability Zones and subnets your Auto Scaling group can use in the chosen VPC."
      errorText={errorText}
    >
      <Multiselect
        placeholder="Select Availability Zones and subnets"
        deselectAriaLabel={deselectLabel}
        filteringType="auto"
        empty="No subnets found"
        options={options}
        invalid={Boolean(errorText)}
        statusType={vpcId && subnets.isPending ? 'loading' : 'finished'}
        loadingText="Loading subnets"
        selectedOptions={chosenOptions(options, subnetIds, vpcId !== null && subnets.isSuccess)}
        tokenLimit={SUBNET_TOKEN_LIMIT}
        onChange={({ detail }) => onChange(selectedValues(detail.selectedOptions))}
      />
    </FormField>
  );
}

/** Auto Scaling registers instances, so only instance target groups of the group's VPC fit. */
export function eligibleTargetGroups(
  targetGroups: readonly TargetGroupOption[] | undefined,
  vpcId: string | null,
): TargetGroupOption[] {
  return (targetGroups ?? []).filter(
    (targetGroup) => targetGroup.targetType === INSTANCE_TARGET_TYPE && targetGroup.vpcId === vpcId,
  );
}

function toTargetGroupOption(targetGroup: TargetGroupOption): MultiselectProps.Option {
  const loadBalancers = targetGroup.loadBalancers.flatMap((item) =>
    item.loadBalancerName ? [item.loadBalancerName] : [],
  );
  return {
    value: targetGroup.targetGroupArn,
    label: `${targetGroup.targetGroupName ?? targetGroup.targetGroupArn} | ${targetGroup.protocol ?? '-'}`,
    description:
      loadBalancers.length > 0 ? `Load balancer: ${loadBalancers.join(', ')}` : 'No load balancer',
  };
}

interface TargetGroupsFieldProps {
  vpcId: string | null;
  targetGroupArns: readonly string[];
  errorText?: string;
  onChange: (targetGroupArns: string[]) => void;
}

export function TargetGroupsField({
  vpcId,
  targetGroupArns,
  errorText,
  onChange,
}: TargetGroupsFieldProps) {
  const targetGroups = useTargetGroupOptions();
  const options = eligibleTargetGroups(targetGroups.data, vpcId).map(toTargetGroupOption);
  return (
    <FormField
      label="Existing load balancer target groups"
      description="Only instance target groups that belong to the same VPC as your Auto Scaling group are available for selection."
      errorText={errorText}
    >
      <Multiselect
        placeholder="Select target groups"
        deselectAriaLabel={deselectLabel}
        filteringType="auto"
        empty="No instance target groups in this VPC"
        options={options}
        invalid={Boolean(errorText)}
        selectedOptions={chosenOptions(
          options,
          targetGroupArns,
          vpcId !== null && targetGroups.isSuccess,
        )}
        onChange={({ detail }) => onChange(selectedValues(detail.selectedOptions))}
        {...lookupStatusProps(targetGroups, 'Loading target groups')}
      />
    </FormField>
  );
}

interface HealthCheckFieldsProps {
  elbHealthCheck: boolean;
  gracePeriod: string;
  gracePeriodError?: string;
  onChange: (changes: { elbHealthCheck?: boolean; healthCheckGracePeriod?: string }) => void;
}

export function HealthCheckFields({
  elbHealthCheck,
  gracePeriod,
  gracePeriodError,
  onChange,
}: HealthCheckFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="EC2 health checks">
        <Box>Always enabled</Box>
      </FormField>
      <FormField label="Additional health check types - optional">
        <Checkbox
          checked={elbHealthCheck}
          description="Elastic Load Balancing monitors whether instances are available to handle requests. When it reports an unhealthy instance, EC2 Auto Scaling can replace it on its next periodic check."
          onChange={({ detail }) => onChange({ elbHealthCheck: detail.checked })}
        >
          Turn on Elastic Load Balancing health checks <Badge color="green">Recommended</Badge>
        </Checkbox>
      </FormField>
      <FormField
        label="Health check grace period"
        description="This time period delays the first health check until your instances finish initializing. It doesn't prevent an instance from terminating when placed into a non-running state."
        errorText={gracePeriodError}
      >
        <SecondsInput
          value={gracePeriod}
          invalid={Boolean(gracePeriodError)}
          onChange={(healthCheckGracePeriod) => onChange({ healthCheckGracePeriod })}
        />
      </FormField>
    </SpaceBetween>
  );
}
