import Button from '@cloudscape-design/components/button';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { RuleStatus } from '../components/RuleStatus';
import { TARGET_KIND_LABELS } from '../eventbridge-format';
import { resourceNameFromArn } from '../../resource-pages';
import { eventbridgePaths } from '../eventbridge-paths';
import { useDeleteSchedule, useScheduleGroups, useSchedules } from './scheduler-queries';
import type { ScheduleSummary } from './scheduler-types';
import { useScheduleStateToggle } from './use-schedule-state-toggle';

const ALL_GROUPS = { value: '', label: 'All schedule groups' };

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ScheduleSummary>[] = [
  {
    id: 'name',
    header: 'Schedule name',
    cell: ({ groupName, name }) => (
      <RouterLink href={eventbridgePaths.schedule(groupName, name)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'group',
    header: 'Schedule group',
    cell: ({ groupName }) => (
      <RouterLink href={eventbridgePaths.scheduleGroup(groupName)}>{groupName}</RouterLink>
    ),
    sortingField: 'groupName',
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ state }) => <RuleStatus state={state} />,
    sortingField: 'state',
  },
  {
    id: 'target',
    header: 'Target',
    cell: ({ targetArn, targetKind }) =>
      `${TARGET_KIND_LABELS[targetKind]}: ${resourceNameFromArn(targetArn)}`,
    sortingField: 'targetArn',
  },
  {
    id: 'modified',
    header: 'Last modified',
    cell: ({ modifiedAt }) => formatDateTime(modifiedAt),
    sortingField: 'modifiedAt',
  },
];

interface SchedulesTableProps {
  /** Shows the schedules of one group only, inside the page of that group. */
  groupName?: string;
}

/** The Schedules page, and the Schedules tab of a group. Built without a capture. */
export function SchedulesTable({ groupName }: SchedulesTableProps) {
  const navigate = useNavigate();
  const groups = useScheduleGroups();
  const [chosenGroup, setChosenGroup] = useState('');
  const shownGroup = groupName ?? chosenGroup;
  const query = useSchedules(shownGroup || undefined);
  const deletion = useDeleteSchedule();
  const stateToggle = useScheduleStateToggle();
  const [scheduleToDelete, setScheduleToDelete] = useState<ScheduleSummary | null>(null);
  const openCreate = () => navigate(eventbridgePaths.createScheduleIn(shownGroup || undefined));
  const groupOptions = [
    ALL_GROUPS,
    ...(groups.data ?? []).map(({ name }) => ({ value: name, label: name })),
  ];

  return (
    <>
      <ResourceTable
        title="Schedules"
        variant={groupName ? 'container' : 'full-page'}
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ arn }) => arn}
        getName={({ name }) => name}
        getSearchTexts={({ name, targetArn }) => [name, targetArn]}
        emptyTitle="No schedules"
        emptyDescription="To get started, create a schedule."
        emptyAction={<Button onClick={openCreate}>Create schedule</Button>}
        isSelectable
        filters={
          groupName ? undefined : (
            <Select
              ariaLabel="Filter by schedule group"
              selectedOption={groupOptions.find(({ value }) => value === chosenGroup) ?? ALL_GROUPS}
              options={groupOptions}
              onChange={({ detail }) => setChosenGroup(detail.selectedOption.value ?? '')}
            />
          )
        }
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              loading={stateToggle.isPending}
              onClick={() => selected && stateToggle.toggle(selected)}
            >
              {selected?.state === 'DISABLED' ? 'Enable' : 'Disable'}
            </Button>
            <Button
              disabled={!selected}
              onClick={() =>
                selected &&
                navigate(eventbridgePaths.editSchedule(selected.groupName, selected.name))
              }
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => setScheduleToDelete(selected ?? null)}>
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create schedule
            </Button>
          </SpaceBetween>
        )}
      />
      {scheduleToDelete && (
        <DeleteResourceModal
          resourceType="schedule"
          name={scheduleToDelete.name}
          deletion={deletion}
          variables={scheduleToDelete}
          onDismiss={() => setScheduleToDelete(null)}
        />
      )}
    </>
  );
}
