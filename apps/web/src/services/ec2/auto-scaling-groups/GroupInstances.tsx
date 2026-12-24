import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { launchTemplateText } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type {
  AutoScalingGroupInstance,
  AutoScalingGroupSummary,
} from './auto-scaling-groups-types';
import {
  AttachInstancesModal,
  LeavingInstancesModal,
  MAX_MOVED_INSTANCES,
} from './InstanceActionModals';
import { useGroupChange } from './use-group-change';

const HEALTHY_STATUS = 'Healthy';
const IN_SERVICE_STATE = 'InService';
const STANDBY_STATE = 'Standby';

const COLUMNS: TableProps.ColumnDefinition<AutoScalingGroupInstance>[] = [
  {
    id: 'instanceId',
    header: 'Instance ID',
    cell: (instance) => (
      <RouterLink href={ec2Paths.instance(instance.instanceId)}>{instance.instanceId}</RouterLink>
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
        <StatusIndicator type={instance.healthStatus === HEALTHY_STATUS ? 'success' : 'error'}>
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
];

type InstanceAction = 'detach' | 'standby' | 'in-service' | 'protect' | 'unprotect';

function instanceMenu(selected: readonly AutoScalingGroupInstance[]) {
  const isEmpty = selected.length === 0;
  const isTooMany = selected.length > MAX_MOVED_INSTANCES;
  const areAll = (state: string) => selected.every((instance) => instance.lifecycleState === state);
  return [
    { id: 'detach', text: 'Detach', disabled: isEmpty || isTooMany },
    {
      id: 'standby',
      text: 'Set to Standby',
      disabled: isEmpty || isTooMany || !areAll(IN_SERVICE_STATE),
    },
    {
      id: 'in-service',
      text: 'Set to InService',
      disabled: isEmpty || isTooMany || !areAll(STANDBY_STATE),
    },
    {
      id: 'protect',
      text: 'Set scale-in protection',
      disabled: isEmpty || selected.every((instance) => instance.protectedFromScaleIn),
    },
    {
      id: 'unprotect',
      text: 'Remove scale-in protection',
      disabled: isEmpty || selected.every((instance) => !instance.protectedFromScaleIn),
    },
  ];
}

interface ProtectionChange {
  instanceIds: string[];
  isProtected: boolean;
}

/** The instances of the group, with what can be done to the selected ones. */
export function GroupInstances({ group }: { group: AutoScalingGroupSummary }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isAttaching, setIsAttaching] = useState(false);
  // Kept apart from the selection, which loses an instance as soon as it leaves the group
  const [leaving, setLeaving] = useState<{
    type: 'detach' | 'standby';
    instanceIds: string[];
  } | null>(null);
  const returning = useGroupChange({
    change: (instanceIds: string[]) => autoScalingGroupsApi.exitStandby(group.name, instanceIds),
    success: (instanceIds) => `Successfully set to InService: ${instanceIds.join(', ')}.`,
    failure: 'Failed to set the instances to InService',
    onDone: () => undefined,
  });
  const protection = useGroupChange({
    change: ({ instanceIds, isProtected }: ProtectionChange) =>
      autoScalingGroupsApi.setScaleInProtection(group.name, instanceIds, isProtected),
    success: ({ instanceIds, isProtected }) =>
      `Successfully ${isProtected ? 'set' : 'removed'} scale-in protection: ${instanceIds.join(', ')}.`,
    failure: 'Failed to change the scale-in protection',
    onDone: () => undefined,
  });
  const selected = group.instances.filter((instance) => selectedIds.includes(instance.instanceId));

  function act(action: InstanceAction): void {
    const instanceIds = selected.map((instance) => instance.instanceId);
    if (action === 'detach' || action === 'standby') setLeaving({ type: action, instanceIds });
    else if (action === 'in-service') returning.save(instanceIds);
    else protection.save({ instanceIds, isProtected: action === 'protect' });
  }

  return (
    <>
      <Table
        items={group.instances}
        trackBy="instanceId"
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) =>
          setSelectedIds(detail.selectedItems.map((instance) => instance.instanceId))
        }
        ariaLabels={{
          selectionGroupLabel: 'Instance selection',
          allItemsSelectionLabel: () => 'Select all instances',
          itemSelectionLabel: (_selection, instance) => `Select ${instance.instanceId}`,
        }}
        header={
          <Header
            counter={`(${group.instances.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <ButtonDropdown
                  items={instanceMenu(selected)}
                  loading={returning.isSaving || protection.isSaving}
                  onItemClick={({ detail }) => act(detail.id as InstanceAction)}
                >
                  Actions
                </ButtonDropdown>
                <Button onClick={() => setIsAttaching(true)}>Attach instances</Button>
              </SpaceBetween>
            }
          >
            Instances
          </Header>
        }
        columnDefinitions={COLUMNS}
        empty={
          <EmptyState
            title="No instances"
            description="This Auto Scaling group has no instances."
          />
        }
      />
      {leaving && (
        <LeavingInstancesModal
          group={group}
          instanceIds={leaving.instanceIds}
          type={leaving.type}
          onDismiss={() => setLeaving(null)}
        />
      )}
      {isAttaching && (
        <AttachInstancesModal group={group} onDismiss={() => setIsAttaching(false)} />
      )}
    </>
  );
}
