import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { launchTemplateText } from './asg-format';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';

const HEALTHY_STATUS = 'Healthy';

export function InstanceManagementTab({ group }: { group: AutoScalingGroupSummary }) {
  return (
    <SpaceBetween size="l">
      <Table
        items={group.instances}
        trackBy="instanceId"
        header={<Header counter={`(${group.instances.length})`}>Instances</Header>}
        columnDefinitions={[
          {
            id: 'instanceId',
            header: 'Instance ID',
            cell: (instance) => (
              <RouterLink href={ec2Paths.instance(instance.instanceId)}>
                {instance.instanceId}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'lifecycle',
            header: 'Lifecycle',
            cell: (instance) => formatValue(instance.lifecycleState),
          },
          {
            id: 'instanceState',
            header: 'Instance state',
            cell: (instance) => <Ec2StateIndicator state={instance.ec2State} />,
          },
          {
            id: 'instanceType',
            header: 'Instance type',
            cell: (instance) => formatValue(instance.instanceType),
          },
          {
            id: 'launchTemplate',
            header: 'Launch template/configuration',
            cell: (instance) => launchTemplateText(instance.launchTemplate),
          },
          {
            id: 'availabilityZone',
            header: 'Availability Zone',
            cell: (instance) => formatValue(instance.availabilityZone),
          },
          {
            id: 'healthStatus',
            header: 'Health status',
            cell: (instance) =>
              instance.healthStatus ? (
                <StatusIndicator
                  type={instance.healthStatus === HEALTHY_STATUS ? 'success' : 'error'}
                >
                  {instance.healthStatus}
                </StatusIndicator>
              ) : (
                MISSING_VALUE
              ),
          },
          {
            id: 'protectedFrom',
            header: 'Protected from',
            cell: (instance) => (instance.protectedFromScaleIn ? 'Scale-in' : MISSING_VALUE),
          },
        ]}
        empty={
          <EmptyState
            title="No instances"
            description="This Auto Scaling group has no instances."
          />
        }
      />
    </SpaceBetween>
  );
}
