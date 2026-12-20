import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  evaluationStatus,
  resourceTypeLabel,
  SOURCE_TYPE_LABELS,
  TELEMETRY_TYPES,
  telemetryState,
} from './telemetry-labels';
import {
  useResourceTelemetry,
  useSetTelemetryEvaluation,
  useTelemetryEvaluation,
} from './telemetry-queries';
import type { ResourceTelemetry } from './telemetry-types';

const RUNNING_STATUS = 'RUNNING';
const STOPPABLE_STATUSES = new Set(['RUNNING', 'STARTING', 'FAILED_STOP']);

function tagsText(tags: Record<string, string>): string {
  const entries = Object.entries(tags);
  if (entries.length === 0) return EMPTY_VALUE;
  return entries.map(([key, value]) => `${key}=${value}`).join(', ');
}

function stateCell(state: string | undefined) {
  const display = telemetryState(state);
  return display ? (
    <StatusIndicator type={display.type}>{display.label}</StatusIndicator>
  ) : (
    EMPTY_VALUE
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ResourceTelemetry>[] = [
  {
    id: 'resource',
    header: 'Resource',
    cell: (resource) => resource.resourceIdentifier,
    sortingField: 'resourceIdentifier',
    isRowHeader: true,
  },
  {
    id: 'resourceType',
    header: 'Resource type',
    cell: (resource) => resourceTypeLabel(resource.resourceType),
    sortingComparator: (first, second) =>
      resourceTypeLabel(first.resourceType).localeCompare(resourceTypeLabel(second.resourceType)),
  },
  ...TELEMETRY_TYPES.map((type): TableProps.ColumnDefinition<ResourceTelemetry> => ({
    id: type,
    header: type,
    cell: (resource) => stateCell(resource.telemetry[type]),
  })),
  {
    id: 'source',
    header: 'Log source',
    cell: (resource) =>
      resource.sourceType
        ? (SOURCE_TYPE_LABELS[resource.sourceType] ?? resource.sourceType)
        : EMPTY_VALUE,
  },
  { id: 'tags', header: 'Tags', cell: (resource) => tagsText(resource.tags) },
];

function ResourcesTable() {
  const resources = useResourceTelemetry(true);
  return (
    <ResourceTable<ResourceTelemetry>
      variant="container"
      title="Resources"
      description="The resources in this account and Region, and the telemetry each one sends."
      query={resources}
      columnDefinitions={COLUMN_DEFINITIONS}
      getKey={(resource) => `${resource.resourceType}/${resource.resourceIdentifier}`}
      getName={(resource) => resource.resourceIdentifier}
      getSearchTexts={(resource) => [
        resource.resourceIdentifier,
        resource.resourceType,
        resourceTypeLabel(resource.resourceType),
        ...Object.keys(resource.tags),
        ...Object.values(resource.tags),
      ]}
      emptyTitle="No resources"
      emptyDescription="Telemetry config found no resources in this account."
    />
  );
}

/** Telemetry config: turn the account's telemetry evaluation on or off, and see its resources. */
export function TelemetryConfigTab() {
  const evaluation = useTelemetryEvaluation();
  const setEvaluation = useSetTelemetryEvaluation();
  const { notify } = useNotifications();
  const reportError = useReportError();

  if (evaluation.isPending) return <LoadingState text="Loading telemetry config" />;
  if (evaluation.error) {
    return (
      <ResourceErrorAlert
        error={evaluation.error}
        resourceLabel="telemetry config"
        onRetry={() => void evaluation.refetch()}
      />
    );
  }

  const { status, failureReason } = evaluation.data;
  const display = evaluationStatus(status);
  const canStop = STOPPABLE_STATUSES.has(status);

  function change(running: boolean): void {
    setEvaluation.mutate(running, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: running ? 'Telemetry config is turning on.' : 'Telemetry config is turning off.',
        }),
      onError: (error) =>
        reportError(
          error,
          running ? 'Failed to turn on telemetry config' : 'Failed to turn off telemetry config',
        ),
    });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Telemetry config finds the resources in this account and shows whether each one sends logs, metrics, traces and insights to CloudWatch."
            actions={
              canStop ? (
                <Button loading={setEvaluation.isPending} onClick={() => change(false)}>
                  Turn off telemetry config
                </Button>
              ) : (
                <Button
                  variant="primary"
                  loading={setEvaluation.isPending}
                  disabled={status === 'STOPPING'}
                  onClick={() => change(true)}
                >
                  Turn on telemetry config
                </Button>
              )
            }
          >
            Telemetry config
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            {
              label: 'Status',
              value: <StatusIndicator type={display.type}>{display.label}</StatusIndicator>,
            },
            { label: 'Failure reason', value: failureReason ?? EMPTY_VALUE },
          ]}
        />
      </Container>
      {status === RUNNING_STATUS ? (
        <ResourcesTable />
      ) : (
        <Container>
          <Box textAlign="center" color="text-body-secondary">
            Turn on telemetry config to see the telemetry of your resources.
          </Box>
        </Container>
      )}
    </SpaceBetween>
  );
}
