import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { AddWidgetModal } from './AddWidgetModal';
import {
  bottomRow,
  createMetricWidget,
  parseDashboardBody,
  serializeDashboard,
} from './dashboard-body';
import { DashboardGrid } from './DashboardGrid';
import { useDashboard, useSaveDashboard } from './dashboards-queries';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const METRIC_DATA_QUERY_PREFIX = ['cloudwatch', 'metric-data'];

/**
 * One custom dashboard (built without a capture): its widgets on the 24-column grid, read-only,
 * with "Add widget" for a new line graph at the bottom and "Save".
 */
export function DashboardPage() {
  const name = useParams().dashboard ?? '';
  const queryClient = useQueryClient();
  const dashboardQuery = useDashboard(name);
  const saveDashboard = useSaveDashboard(name);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const [addedWidgets, setAddedWidgets] = useState<unknown[]>([]);
  const [isAddingWidget, setIsAddingWidget] = useState(false);

  if (dashboardQuery.isPending) {
    return <LoadingState text="Loading dashboard" />;
  }
  if (dashboardQuery.error) {
    return isNotFound(dashboardQuery.error) ? (
      <NotFoundState
        title="Dashboard not found"
        message={`The dashboard ${name} does not exist.`}
        backHref={cloudwatchPaths.dashboards}
        backText="View all dashboards"
      />
    ) : (
      <ResourceErrorAlert
        error={dashboardQuery.error}
        resourceLabel="dashboard"
        onRetry={() => void dashboardQuery.refetch()}
      />
    );
  }

  const stored = parseDashboardBody(dashboardQuery.data.body);
  if (!stored.ok) {
    return (
      <Alert type="error" header="The dashboard cannot be shown">
        {stored.error}
      </Alert>
    );
  }
  const bodyToSave = serializeDashboard(stored.dashboard, addedWidgets);
  const shown = parseDashboardBody(bodyToSave);
  const widgets = shown.ok ? shown.dashboard.widgets : stored.dashboard.widgets;
  const hasChanges = addedWidgets.length > 0;

  function save(): void {
    saveDashboard.mutate(bodyToSave, {
      onSuccess: (validationMessages) => {
        setAddedWidgets([]);
        notify({ type: 'success', content: `Dashboard ${name} saved.` });
        for (const validation of validationMessages) {
          notify({
            type: 'warning',
            header: 'CloudWatch returned a validation message',
            content: validation.dataPath
              ? `${validation.dataPath}: ${validation.message}`
              : validation.message,
          });
        }
      },
      onError: (error) => reportError(error, `Failed to save dashboard ${name}`),
    });
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <MetricTimeRangeControl value={range} onChange={setRange} label="Date time range" />
            <Button
              iconName="refresh"
              ariaLabel="Refresh"
              onClick={() =>
                void queryClient.invalidateQueries({ queryKey: METRIC_DATA_QUERY_PREFIX })
              }
            />
            <Button onClick={() => setIsAddingWidget(true)}>Add widget</Button>
            <Button
              variant="primary"
              disabled={!hasChanges}
              loading={saveDashboard.isPending}
              onClick={save}
            >
              Save
            </Button>
          </SpaceBetween>
        }
      >
        {name}
      </Header>
      {hasChanges && (
        <Alert type="info">
          The dashboard has unsaved changes. Choose Save to keep the new widgets.
        </Alert>
      )}
      {widgets.length === 0 ? (
        <Container>
          <EmptyState
            title="This dashboard is empty"
            description="Add a widget to graph your metrics."
            action={<Button onClick={() => setIsAddingWidget(true)}>Add widget</Button>}
          />
        </Container>
      ) : (
        <DashboardGrid widgets={widgets} range={range} />
      )}
      {isAddingWidget && (
        <AddWidgetModal
          range={range}
          onDismiss={() => setIsAddingWidget(false)}
          onAdd={(metrics, title) => {
            setAddedWidgets((current) => [
              ...current,
              createMetricWidget(metrics, title, bottomRow(widgets)),
            ]);
            setIsAddingWidget(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}
