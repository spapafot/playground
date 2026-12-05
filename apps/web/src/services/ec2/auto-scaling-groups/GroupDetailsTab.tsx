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
import { formatDetailDate, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  formatList,
  formatSeconds,
  groupStatusLabel,
  healthCheckTypesLabel,
  onOff,
  resolveVersion,
  targetGroupNameFromArn,
  versionLabel,
} from './asg-format';
import { EditGroupSizeModal } from './AutoScalingGroupModals';
import { useLaunchTemplateVersions } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';
import { LaunchTemplateDetails } from './LaunchTemplateDetails';

const DETAIL_COLUMNS = 3;
const TWO_COLUMNS = 2;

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

function LaunchTemplateContainer({ group }: { group: AutoScalingGroupSummary }) {
  const reference = group.launchTemplate;
  const versions = useLaunchTemplateVersions(reference?.launchTemplateId ?? null);
  return (
    <Container header={<Header variant="h2">Launch template</Header>}>
      {reference?.launchTemplateId ? (
        <LaunchTemplateDetails
          launchTemplateId={reference.launchTemplateId}
          launchTemplateName={reference.launchTemplateName}
          version={resolveVersion(versions.data, reference.version)}
          versionText={versionLabel(reference.version)}
        />
      ) : (
        <Box>{MISSING_VALUE}</Box>
      )}
    </Container>
  );
}

/** The Details tab: the group's settings in the console's containers. */
export function GroupDetailsTab({ group }: { group: AutoScalingGroupSummary }) {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" actions={<Button onClick={() => setIsEditing(true)}>Edit</Button>}>
            Group details
          </Header>
        }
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
      <LaunchTemplateContainer group={group} />
      <Container header={<Header variant="h2">Network</Header>}>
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
      <Container header={<Header variant="h2">Load balancing</Header>}>
        <KeyValuePairs
          columns={TWO_COLUMNS}
          items={[
            {
              label: 'Load balancer target groups',
              value: (
                <Lines
                  values={group.targetGroupArns.map((arn) => (
                    <RouterLink key={arn} href={ec2Paths.targetGroup(targetGroupNameFromArn(arn))}>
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
      <Container header={<Header variant="h2">Health checks</Header>}>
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
      <Container header={<Header variant="h2">Advanced configurations</Header>}>
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            { label: 'Default cooldown', value: formatSeconds(group.defaultCooldown) },
            { label: 'Termination policies', value: formatList(group.terminationPolicies) },
            { label: 'Suspended processes', value: formatList(group.suspendedProcesses) },
            {
              label: 'Maximum instance lifetime',
              value: formatSeconds(group.maxInstanceLifetime),
            },
            { label: 'Default instance warmup', value: formatSeconds(group.defaultInstanceWarmup) },
            { label: 'Capacity rebalance', value: onOff(group.capacityRebalance) },
            {
              label: 'Instance scale-in protection',
              value: onOff(group.newInstancesProtectedFromScaleIn),
            },
          ]}
        />
      </Container>
      {isEditing && <EditGroupSizeModal group={group} onDismiss={() => setIsEditing(false)} />}
    </SpaceBetween>
  );
}
