import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { eventbridgePaths } from '../eventbridge-paths';
import { useDeleteScheduleGroup, useScheduleGroups } from './scheduler-queries';
import type { ScheduleGroup } from './scheduler-types';

export const DEFAULT_GROUP_REASON = "The default schedule group can't be deleted.";

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ScheduleGroup>[] = [
  {
    id: 'name',
    header: 'Schedule group name',
    cell: ({ name }) => <RouterLink href={eventbridgePaths.scheduleGroup(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ state }) =>
      state === 'ACTIVE' ? (
        <StatusIndicator type="success">Active</StatusIndicator>
      ) : (
        <StatusIndicator type="in-progress">Deleting</StatusIndicator>
      ),
    sortingField: 'state',
  },
  {
    id: 'created',
    header: 'Created',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'modified',
    header: 'Last modified',
    cell: ({ modifiedAt }) => formatDateTime(modifiedAt),
    sortingField: 'modifiedAt',
  },
];

/** Built without a capture. */
export function ScheduleGroupsPage() {
  const navigate = useNavigate();
  const query = useScheduleGroups();
  const deletion = useDeleteScheduleGroup();
  const [groupToDelete, setGroupToDelete] = useState<ScheduleGroup | null>(null);

  return (
    <>
      <ResourceTable
        title="Schedule groups"
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ arn }) => arn}
        getName={({ name }) => name}
        getSearchTexts={({ name }) => [name]}
        emptyTitle="No schedule groups"
        emptyDescription="There are no schedule groups."
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected || selected.isDefault}
              disabledReason={selected?.isDefault ? DEFAULT_GROUP_REASON : undefined}
              onClick={() => setGroupToDelete(selected ?? null)}
            >
              Delete
            </Button>
            <Button
              variant="primary"
              onClick={() => navigate(eventbridgePaths.createScheduleGroup)}
            >
              Create schedule group
            </Button>
          </SpaceBetween>
        )}
      />
      {groupToDelete && (
        <DeleteResourceModal
          resourceType="schedule group"
          name={groupToDelete.name}
          deletion={deletion}
          variables={groupToDelete.name}
          onDismiss={() => setGroupToDelete(null)}
        >
          Every schedule in the group is deleted with it.
        </DeleteResourceModal>
      )}
    </>
  );
}
