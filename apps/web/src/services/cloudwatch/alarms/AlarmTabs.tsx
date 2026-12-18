import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { formatUtcDateTime } from '../metrics/metrics-format';
import { alarmStateDisplay, alarmTypeLabel } from './alarm-format';
import { useAlarmHistory, useAlarmTags, useChildAlarms } from './alarms-queries';
import { ManageAlarmTagsModal } from './ManageAlarmTagsModal';

const HISTORY_TYPE_LABELS: Readonly<Record<string, string>> = {
  ConfigurationUpdate: 'Configuration update',
  StateUpdate: 'State update',
  Action: 'Action',
};

export function HistoryTab({ alarmName }: { alarmName: string }) {
  const history = useAlarmHistory(alarmName);
  return (
    <Table
      items={history.data ?? []}
      loading={history.isPending}
      loadingText="Loading history"
      variant="embedded"
      header={
        <Header
          counter={history.data ? `(${history.data.length})` : undefined}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh history"
              loading={history.isFetching && !history.isPending}
              onClick={() => void history.refetch()}
            />
          }
        >
          History
        </Header>
      }
      ariaLabels={{ tableLabel: 'Alarm history' }}
      empty={
        history.error ? (
          <ResourceErrorAlert
            error={history.error}
            resourceLabel="alarm history"
            onRetry={() => void history.refetch()}
          />
        ) : (
          <EmptyState title="No history" description="This alarm has no history yet." />
        )
      }
      columnDefinitions={[
        {
          id: 'date',
          header: 'Date (UTC)',
          cell: (item) => formatUtcDateTime(item.timestamp),
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: (item) => HISTORY_TYPE_LABELS[item.type] ?? item.type },
        { id: 'description', header: 'Description', cell: (item) => item.summary },
      ]}
    />
  );
}

/** The alarms a composite alarm's rule names, with their current state. */
export function ChildAlarmsTab({ alarmName }: { alarmName: string }) {
  const children = useChildAlarms(alarmName, true);
  return (
    <Table
      items={children.data ?? []}
      loading={children.isPending}
      loadingText="Loading alarms"
      variant="embedded"
      trackBy="name"
      header={
        <Header
          counter={children.data ? `(${children.data.length})` : undefined}
          description="The alarms this composite alarm's rule names."
        >
          Alarms in the rule
        </Header>
      }
      ariaLabels={{ tableLabel: 'Alarms in the rule' }}
      empty={
        children.error ? (
          <ResourceErrorAlert
            error={children.error}
            resourceLabel="alarms in the rule"
            onRetry={() => void children.refetch()}
          />
        ) : (
          <EmptyState title="No alarms" description="The rule names no other alarm." />
        )
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (child) => (
            <RouterLink href={cloudwatchPaths.alarm(child.name)}>{child.name}</RouterLink>
          ),
          isRowHeader: true,
        },
        {
          id: 'state',
          header: 'State',
          cell: (child) => {
            const state = alarmStateDisplay(child.state);
            return <StatusIndicator type={state.statusType}>{state.label}</StatusIndicator>;
          },
        },
        { id: 'type', header: 'Type', cell: (child) => alarmTypeLabel(child.type) },
      ]}
    />
  );
}

export function TagsTab({ alarmName }: { alarmName: string }) {
  const tags = useAlarmTags(alarmName);
  const [isManaging, setIsManaging] = useState(false);
  if (tags.error) {
    return (
      <ResourceErrorAlert
        error={tags.error}
        resourceLabel="tags"
        onRetry={() => void tags.refetch()}
      />
    );
  }
  if (!tags.data) return <LoadingState text="Loading tags" />;
  return (
    <>
      <TagsTable
        tags={tags.data}
        emptyDescription="No tags are associated with this alarm."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageAlarmTagsModal
          alarmName={alarmName}
          tags={tags.data}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
