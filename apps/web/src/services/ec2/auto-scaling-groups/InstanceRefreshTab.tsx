import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { usesNumberedVersion } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { isRefreshActive, useInstanceRefreshes } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary, InstanceRefreshSummary } from './auto-scaling-groups-types';
import { StartInstanceRefreshModal } from './StartInstanceRefreshModal';
import { useGroupChange } from './use-group-change';

const TIME_COLUMN_MIN_WIDTH = 220;
/** Keeps "Rollback successful" on one line. */
const STATUS_COLUMN_MIN_WIDTH = 190;

const STATUS_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  Successful: 'success',
  RollbackSuccessful: 'success',
  Failed: 'error',
  RollbackFailed: 'error',
  Cancelled: 'stopped',
};
const STATUS_LABELS: Readonly<Record<string, string>> = {
  InProgress: 'In progress',
  RollbackInProgress: 'Rollback in progress',
  RollbackFailed: 'Rollback failed',
  RollbackSuccessful: 'Rollback successful',
};

// Kept outside the component: the table compares the sorting functions by identity
const COLUMNS: TableProps.ColumnDefinition<InstanceRefreshSummary>[] = [
  {
    id: 'instanceRefreshId',
    header: 'Instance refresh ID',
    cell: (refresh) => refresh.instanceRefreshId,
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    minWidth: STATUS_COLUMN_MIN_WIDTH,
    cell: (refresh) =>
      refresh.status ? (
        <StatusIndicator type={STATUS_TYPES[refresh.status] ?? 'in-progress'}>
          {STATUS_LABELS[refresh.status] ?? refresh.status}
        </StatusIndicator>
      ) : (
        MISSING_VALUE
      ),
  },
  {
    id: 'percentageComplete',
    header: 'Complete',
    cell: (refresh) =>
      refresh.percentageComplete === null ? MISSING_VALUE : `${refresh.percentageComplete}%`,
  },
  {
    id: 'instancesToUpdate',
    header: 'Instances to update',
    cell: (refresh) => formatValue(refresh.instancesToUpdate),
  },
  {
    id: 'statusReason',
    header: 'Status reason',
    cell: (refresh) => refresh.statusReason ?? MISSING_VALUE,
  },
  {
    id: 'startTime',
    header: 'Start time',
    cell: (refresh) => formatDetailDate(refresh.startTime),
    sortingField: 'startTime',
    minWidth: TIME_COLUMN_MIN_WIDTH,
  },
  {
    id: 'endTime',
    header: 'End time',
    cell: (refresh) => formatDetailDate(refresh.endTime),
    minWidth: TIME_COLUMN_MIN_WIDTH,
  },
];

/** Why the active refresh cannot be rolled back, or undefined when it can. */
function rollBackReason(
  refresh: InstanceRefreshSummary,
  group: AutoScalingGroupSummary,
): string | undefined {
  if (refresh.launchTemplateVersion === null) {
    return 'The refresh does not change the launch template, so there is nothing to go back to.';
  }
  return usesNumberedVersion(group)
    ? undefined
    : 'The group must use a numbered launch template version, not Default or Latest.';
}

/** The Instance refresh tab: one refresh at a time, and the ones before it. */
export function InstanceRefreshTab({ group }: { group: AutoScalingGroupSummary }) {
  const refreshes = useInstanceRefreshes(group.name);
  const [isStarting, setIsStarting] = useState(false);
  const active = refreshes.data?.find(isRefreshActive);
  const cancellation = useGroupChange({
    change: () => autoScalingGroupsApi.cancelInstanceRefresh(group.name),
    success: 'The instance refresh is being cancelled. Replaced instances stay.',
    failure: 'Failed to cancel the instance refresh',
    onDone: () => undefined,
  });
  const rollback = useGroupChange({
    change: () => autoScalingGroupsApi.rollBackInstanceRefresh(group.name),
    success: 'The instance refresh is being rolled back.',
    failure: 'Failed to roll back the instance refresh',
    onDone: () => undefined,
  });
  const noRollBackReason = active && rollBackReason(active, group);

  return (
    <>
      <ResourceTable
        title="Instance refreshes"
        variant="container"
        query={refreshes}
        getKey={(refresh) => refresh.instanceRefreshId}
        getName={(refresh) => refresh.instanceRefreshId}
        getSearchTexts={(refresh) => [refresh.instanceRefreshId, refresh.status ?? '']}
        columnDefinitions={COLUMNS}
        emptyTitle="No instance refreshes"
        emptyDescription="An instance refresh replaces the instances of the group in steps."
        renderActions={() => (
          <SpaceBetween direction="horizontal" size="xs">
            <ButtonDropdown
              loading={cancellation.isSaving || rollback.isSaving}
              items={[
                { id: 'cancel', text: 'Cancel', disabled: !active },
                {
                  id: 'rollback',
                  text: 'Roll back',
                  disabled: !active || noRollBackReason !== undefined,
                  disabledReason: noRollBackReason,
                },
              ]}
              onItemClick={({ detail }) =>
                detail.id === 'cancel' ? cancellation.save() : rollback.save()
              }
            >
              Actions
            </ButtonDropdown>
            <Button
              disabled={active !== undefined}
              disabledReason="Another instance refresh is in progress."
              onClick={() => setIsStarting(true)}
            >
              Start instance refresh
            </Button>
          </SpaceBetween>
        )}
      />
      {isStarting && (
        <StartInstanceRefreshModal group={group} onDismiss={() => setIsStarting(false)} />
      )}
    </>
  );
}
