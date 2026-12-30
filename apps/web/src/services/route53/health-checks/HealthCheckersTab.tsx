import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tiles from '@cloudscape-design/components/tiles';
import { useCollection } from '@cloudscape-design/collection-hooks';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../utils/format';
import { useHealthCheckers } from '../health-checks-queries';
import type { CheckerObservation, HealthCheck, HealthCheckers } from '../route53-types';
import { hasEndpoint, HEALTH_CHECKER_REGIONS, resourceOf } from './health-check-format';

const TITLE = 'Health checkers';

interface CheckerRow extends CheckerObservation {
  regionName: string;
}

const REGION_COLUMN: TableProps.ColumnDefinition<CheckerRow> = {
  id: 'region',
  header: 'Region',
  cell: ({ regionName }) => regionName,
  sortingField: 'regionName',
  isRowHeader: true,
};
const COLUMNS: TableProps.ColumnDefinition<CheckerRow>[] = [
  REGION_COLUMN,
  { id: 'ip', header: 'IP', cell: ({ ipAddress }) => ipAddress, sortingField: 'ipAddress' },
  {
    id: 'checkedAt',
    header: 'Last checked',
    cell: ({ checkedAt }) => formatDateTime(checkedAt),
    sortingField: 'checkedAt',
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => (
      <StatusIndicator type={status.startsWith('Success') ? 'success' : 'error'}>
        {status}
      </StatusIndicator>
    ),
    sortingField: 'status',
  },
];

type View = keyof HealthCheckers;
const EMPTY_TEXTS: Record<View, string> = {
  current: 'No health checker has asked the endpoint yet, or the health check is disabled.',
  lastFailure: 'No health checker has seen a failure.',
};

function CheckersTable({ healthCheckId }: { healthCheckId: string }) {
  const { data, error, isPending, isFetching, refetch } = useHealthCheckers(healthCheckId);
  const [view, setView] = useState<View>('current');
  const rows = (data?.[view] ?? []).map((observation) => ({
    ...observation,
    regionName: HEALTH_CHECKER_REGIONS[observation.region] ?? observation.region,
  }));
  const { items, collectionProps } = useCollection(rows, {
    filtering: {
      empty: <EmptyState title="No health checkers" description={EMPTY_TEXTS[view]} />,
    },
    sorting: { defaultState: { sortingColumn: REGION_COLUMN } },
  });
  return (
    <SpaceBetween size="l">
      <FormField label="View options">
        <Tiles
          columns={2}
          value={view}
          items={[
            { value: 'current', label: 'View current status' },
            { value: 'lastFailure', label: 'View last failed check' },
          ]}
          onChange={({ detail }) => setView(detail.value as View)}
        />
      </FormField>
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="health checkers"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMNS}
        loading={isPending}
        loadingText="Loading health checkers"
        ariaLabels={{ tableLabel: TITLE }}
        header={
          <Header
            info={<InfoLink topic={TITLE} />}
            description="The status of health checkers per Region."
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh health checkers"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            {TITLE}
          </Header>
        }
      />
    </SpaceBetween>
  );
}

export function HealthCheckersTab({ healthCheck }: { healthCheck: HealthCheck }) {
  if (hasEndpoint(healthCheck)) return <CheckersTable healthCheckId={healthCheck.id} />;
  return (
    <Alert type="info">
      {resourceOf(healthCheck) === 'calculated'
        ? 'A calculated health check has no health checkers. Its status comes from the health checks that it monitors.'
        : 'This health check has no health checkers. Its status comes from the CloudWatch alarm.'}
    </Alert>
  );
}
