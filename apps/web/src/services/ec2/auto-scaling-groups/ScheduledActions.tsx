import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useGroupMutation, useScheduledActions } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary, ScheduledActionSummary } from './auto-scaling-groups-types';
import { ScheduledActionModal } from './ScheduledActionModal';

const TIME_COLUMN_MIN_WIDTH = 220;
/** Keeps a zone such as America/New_York on one line. */
const TIME_ZONE_COLUMN_MIN_WIDTH = 160;

// Kept outside the component: the table compares the sorting functions by identity
const COLUMNS: TableProps.ColumnDefinition<ScheduledActionSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (action) => action.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'startTime',
    header: 'Start time',
    cell: (action) => formatDetailDate(action.startTime),
    sortingField: 'startTime',
    minWidth: TIME_COLUMN_MIN_WIDTH,
  },
  {
    id: 'endTime',
    header: 'End time',
    cell: (action) => formatDetailDate(action.endTime),
    minWidth: TIME_ZONE_COLUMN_MIN_WIDTH,
  },
  { id: 'recurrence', header: 'Recurrence', cell: (action) => action.recurrence ?? 'Once' },
  {
    id: 'timeZone',
    header: 'Time zone',
    cell: (action) => action.timeZone ?? MISSING_VALUE,
    minWidth: TIME_ZONE_COLUMN_MIN_WIDTH,
  },
  {
    id: 'desiredCapacity',
    header: 'Desired capacity',
    cell: (action) => formatValue(action.desiredCapacity),
  },
  { id: 'minSize', header: 'Min', cell: (action) => formatValue(action.minSize) },
  { id: 'maxSize', header: 'Max', cell: (action) => formatValue(action.maxSize) },
];

type OpenDialog = { type: 'create' } | { type: 'edit' | 'delete'; action: ScheduledActionSummary };

/** "Scheduled actions" of the Automatic scaling tab. */
export function ScheduledActions({ group }: { group: AutoScalingGroupSummary }) {
  const actions = useScheduledActions(group.name);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const deletion = useGroupMutation((name: string) =>
    autoScalingGroupsApi.deleteScheduledAction(group.name, name),
  );
  const close = () => setDialog(null);

  return (
    <>
      <ResourceTable
        title="Scheduled actions"
        variant="container"
        query={actions}
        getKey={(action) => action.name}
        getName={(action) => action.name}
        getSearchTexts={(action) => [action.name, action.recurrence ?? '']}
        columnDefinitions={COLUMNS}
        emptyTitle="No scheduled actions"
        emptyDescription="This Auto Scaling group has no scheduled actions."
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <ButtonDropdown
              items={[
                { id: 'edit', text: 'Edit', disabled: !selected },
                { id: 'delete', text: 'Delete', disabled: !selected },
              ]}
              onItemClick={({ detail }) => {
                if (selected) setDialog({ type: detail.id as 'edit' | 'delete', action: selected });
              }}
            >
              Actions
            </ButtonDropdown>
            <Button onClick={() => setDialog({ type: 'create' })}>Create scheduled action</Button>
          </SpaceBetween>
        )}
      />
      {dialog?.type === 'create' && (
        <ScheduledActionModal
          groupName={group.name}
          takenNames={(actions.data ?? []).map((action) => action.name)}
          onDismiss={close}
        />
      )}
      {dialog?.type === 'edit' && (
        <ScheduledActionModal
          groupName={group.name}
          action={dialog.action}
          takenNames={[]}
          onDismiss={close}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteResourceModal
          resourceType="scheduled action"
          name={dialog.action.name}
          deletion={deletion}
          variables={dialog.action.name}
          onDismiss={close}
        />
      )}
    </>
  );
}
