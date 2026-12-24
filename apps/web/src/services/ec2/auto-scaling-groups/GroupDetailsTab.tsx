import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { SubnetLink } from '../../vpc/components/network-links';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  DELETION_PROTECTION_OPTIONS,
  formatList,
  formatSeconds,
  groupStatusLabel,
  healthCheckTypesLabel,
  labelsOf,
  onOff,
  resolveVersion,
  SCALING_PROCESS_OPTIONS,
  targetGroupNameFromArn,
  TERMINATION_POLICY_OPTIONS,
  versionLabel,
} from './asg-format';
import { EditGroupSizeModal } from './AutoScalingGroupModals';
import { useLaunchTemplateVersions } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary, MixedInstancesSummary } from './auto-scaling-groups-types';
import {
  EditAdvancedConfigurationsModal,
  EditHealthChecksModal,
  EditLaunchTemplateModal,
  EditLoadBalancingModal,
  EditMaintenancePolicyModal,
  EditNetworkModal,
} from './GroupSettingsModals';
import { maintenanceBehaviorLabel, maintenanceBehaviorOf } from './instance-maintenance';
import { LaunchTemplateDetails } from './LaunchTemplateDetails';

const DETAIL_COLUMNS = 3;
const TWO_COLUMNS = 2;

function formatPercentage(percentage: number | null | undefined): string {
  return percentage === null || percentage === undefined ? MISSING_VALUE : `${percentage}%`;
}

/** One value per line, as the console lists subnets and target groups. */
function Lines({ values }: { values: readonly ReactNode[] }) {
  if (values.length === 0) return <>{MISSING_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      {values.map((value, index) => (
        <Box key={index}>{value}</Box>
      ))}
    </SpaceBetween>
  );
}

type EditableSection =
  | 'size'
  | 'launch-template'
  | 'network'
  | 'load-balancing'
  | 'health-checks'
  | 'maintenance-policy'
  | 'advanced';

interface SectionHeaderProps {
  title: string;
  onEdit: () => void;
}

function SectionHeader({ title, onEdit }: SectionHeaderProps) {
  return (
    <Header
      variant="h2"
      actions={
        <Button ariaLabel={`Edit ${title.toLowerCase()}`} onClick={onEdit}>
          Edit
        </Button>
      }
    >
      {title}
    </Header>
  );
}

/** The instance types and purchase options that the group uses with its launch template. */
function MixedInstancesDetails({ policy }: { policy: MixedInstancesSummary }) {
  return (
    <SpaceBetween size="s">
      <Header variant="h3" description="Its instance types replace the one of the launch template.">
        Mixed instances policy
      </Header>
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Instance types', value: formatList(policy.instanceTypes) },
          { label: 'On-Demand base capacity', value: formatValue(policy.onDemandBaseCapacity) },
          {
            label: 'On-Demand percentage above base',
            value: formatPercentage(policy.onDemandPercentageAboveBaseCapacity),
          },
          { label: 'Spot allocation strategy', value: formatValue(policy.spotAllocationStrategy) },
        ]}
      />
    </SpaceBetween>
  );
}

interface LaunchTemplateContainerProps {
  group: AutoScalingGroupSummary;
  onEdit: () => void;
}

function LaunchTemplateContainer({ group, onEdit }: LaunchTemplateContainerProps) {
  const reference = group.launchTemplate;
  const versions = useLaunchTemplateVersions(reference?.launchTemplateId ?? null);
  return (
    <Container header={<SectionHeader title="Launch template" onEdit={onEdit} />}>
      {reference?.launchTemplateId ? (
        <SpaceBetween size="l">
          <LaunchTemplateDetails
            launchTemplateId={reference.launchTemplateId}
            launchTemplateName={reference.launchTemplateName}
            version={resolveVersion(versions.data, reference.version)}
            versionText={versionLabel(reference.version)}
          />
          {group.mixedInstancesPolicy && (
            <MixedInstancesDetails policy={group.mixedInstancesPolicy} />
          )}
        </SpaceBetween>
      ) : (
        <Box>{MISSING_VALUE}</Box>
      )}
    </Container>
  );
}

/** The Details tab: the group's settings in the console's containers. */
export function GroupDetailsTab({ group }: { group: AutoScalingGroupSummary }) {
  const [editing, setEditing] = useState<EditableSection | null>(null);
  const close = () => setEditing(null);
  return (
    <>
      <SpaceBetween size="l">
        <Container
          header={<SectionHeader title="Group details" onEdit={() => setEditing('size')} />}
        >
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              { label: 'Auto Scaling group name', value: group.name },
              { label: 'Desired capacity', value: String(group.desiredCapacity) },
              { label: 'Minimum capacity', value: String(group.minSize) },
              { label: 'Maximum capacity', value: String(group.maxSize) },
              { label: 'Status', value: groupStatusLabel(group) ?? MISSING_VALUE },
              { label: 'Date created', value: formatDetailDate(group.createdTime) },
              {
                label: 'Amazon Resource Name (ARN)',
                value: group.arn ? <CopyableValue label="ARN" value={group.arn} /> : MISSING_VALUE,
              },
            ]}
          />
        </Container>
        <LaunchTemplateContainer group={group} onEdit={() => setEditing('launch-template')} />
        <Container header={<SectionHeader title="Network" onEdit={() => setEditing('network')} />}>
          <KeyValuePairs
            columns={TWO_COLUMNS}
            items={[
              { label: 'Availability Zones', value: formatList(group.availabilityZones) },
              {
                label: 'Subnet ID',
                value: (
                  <Lines
                    values={group.subnetIds.map((subnetId) => (
                      <SubnetLink key={subnetId} subnetId={subnetId} />
                    ))}
                  />
                ),
              },
            ]}
          />
        </Container>
        <Container
          header={
            <SectionHeader title="Load balancing" onEdit={() => setEditing('load-balancing')} />
          }
        >
          <KeyValuePairs
            columns={TWO_COLUMNS}
            items={[
              {
                label: 'Load balancer target groups',
                value: (
                  <Lines
                    values={group.targetGroupArns.map((arn) => (
                      <RouterLink
                        key={arn}
                        href={ec2Paths.targetGroup(targetGroupNameFromArn(arn))}
                      >
                        {targetGroupNameFromArn(arn)}
                      </RouterLink>
                    ))}
                  />
                ),
              },
              { label: 'Classic Load Balancers', value: formatList(group.loadBalancerNames) },
            ]}
          />
        </Container>
        <Container
          header={
            <SectionHeader title="Health checks" onEdit={() => setEditing('health-checks')} />
          }
        >
          <KeyValuePairs
            columns={TWO_COLUMNS}
            items={[
              { label: 'Health check type', value: healthCheckTypesLabel(group.healthCheckType) },
              {
                label: 'Health check grace period',
                value: formatSeconds(group.healthCheckGracePeriod),
              },
            ]}
          />
        </Container>
        <Container
          header={
            <SectionHeader
              title="Instance maintenance policy"
              onEdit={() => setEditing('maintenance-policy')}
            />
          }
        >
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              {
                label: 'Replacement behavior',
                value: maintenanceBehaviorLabel(
                  maintenanceBehaviorOf(group.instanceMaintenancePolicy),
                ),
              },
              {
                label: 'Minimum healthy percentage',
                value: formatPercentage(group.instanceMaintenancePolicy?.minHealthyPercentage),
              },
              {
                label: 'Maximum healthy percentage',
                value: formatPercentage(group.instanceMaintenancePolicy?.maxHealthyPercentage),
              },
            ]}
          />
        </Container>
        <Container
          header={
            <SectionHeader title="Advanced configurations" onEdit={() => setEditing('advanced')} />
          }
        >
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              { label: 'Default cooldown', value: formatSeconds(group.defaultCooldown) },
              {
                label: 'Termination policies',
                value: labelsOf(group.terminationPolicies, TERMINATION_POLICY_OPTIONS),
              },
              {
                label: 'Suspended processes',
                value: labelsOf(group.suspendedProcesses, SCALING_PROCESS_OPTIONS),
              },
              {
                label: 'Maximum instance lifetime',
                value: formatSeconds(group.maxInstanceLifetime),
              },
              {
                label: 'Default instance warmup',
                value: formatSeconds(group.defaultInstanceWarmup),
              },
              { label: 'Capacity rebalance', value: onOff(group.capacityRebalance) },
              {
                label: 'Instance scale-in protection',
                value: onOff(group.newInstancesProtectedFromScaleIn),
              },
              {
                label: 'Deletion protection',
                value: labelsOf([group.deletionProtection], DELETION_PROTECTION_OPTIONS),
              },
            ]}
          />
        </Container>
      </SpaceBetween>
      {editing === 'size' && <EditGroupSizeModal group={group} onDismiss={close} />}
      {editing === 'launch-template' && <EditLaunchTemplateModal group={group} onDismiss={close} />}
      {editing === 'network' && <EditNetworkModal group={group} onDismiss={close} />}
      {editing === 'load-balancing' && <EditLoadBalancingModal group={group} onDismiss={close} />}
      {editing === 'health-checks' && <EditHealthChecksModal group={group} onDismiss={close} />}
      {editing === 'maintenance-policy' && (
        <EditMaintenancePolicyModal group={group} onDismiss={close} />
      )}
      {editing === 'advanced' && (
        <EditAdvancedConfigurationsModal group={group} onDismiss={close} />
      )}
    </>
  );
}
