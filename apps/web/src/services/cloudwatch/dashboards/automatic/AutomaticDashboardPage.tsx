import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { cloudwatchPaths } from '../../cloudwatch-paths';
import { namespaceLabel } from '../../metrics/metrics-model';
import { useMetrics } from '../../metrics/metrics-queries';
import { relativeRange, type GraphTimeRange } from '../../time-range/graph-time-range';
import { GraphTimeRangeControl } from '../../time-range/GraphTimeRangeControl';
import { parseWidgets } from '../dashboard-body';
import { takenNameError } from '../dashboard-name';
import { DashboardGrid } from '../DashboardGrid';
import { DashboardNameModal } from '../DashboardNameModal';
import { automaticDashboardsPath } from '../dashboard-list-tabs';
import { useCreateDashboard } from '../dashboards-queries';
import { DashboardRefreshButton } from '../page/DashboardRefreshButton';
import { useDashboardRefresh } from '../page/use-dashboard-refresh';
import { automaticDashboardBody } from './automatic-dashboards';

const DEFAULT_RANGE = relativeRange('3h');

/**
 * A namespace's automatic dashboard (built without a capture): a SEARCH graph per metric, the
 * service's main metrics first. It is read-only; "Save dashboard as" copies it to a custom one.
 */
export function AutomaticDashboardPage() {
  const namespace = useParams().namespace ?? '';
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const metricsQuery = useMetrics();
  const createDashboard = useCreateDashboard();
  const refresh = useDashboardRefresh();
  const [range, setRange] = useState<GraphTimeRange>(DEFAULT_RANGE);
  const [isSavingAs, setIsSavingAs] = useState(false);
  const metrics = metricsQuery.data;
  const body = useMemo(
    () => automaticDashboardBody(namespace, metrics ?? []),
    [namespace, metrics],
  );
  const widgets = useMemo(() => parseWidgets(body.widgets), [body]);

  if (metricsQuery.isPending) {
    return <LoadingState text="Loading dashboard" />;
  }
  if (metricsQuery.error) {
    return (
      <ResourceErrorAlert
        error={metricsQuery.error}
        resourceLabel="metrics"
        onRetry={() => void metricsQuery.refetch()}
      />
    );
  }
  if (widgets.length === 0) {
    return (
      <NotFoundState
        title="Automatic dashboard not found"
        message={`There are no metrics in the namespace ${namespace}.`}
        backHref={automaticDashboardsPath()}
        backText="View automatic dashboards"
      />
    );
  }

  const label = namespaceLabel(namespace);
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={`Built from the metrics in ${namespace}.`}
        actions={
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <GraphTimeRangeControl value={range} onChange={setRange} />
            <DashboardRefreshButton
              autoRefreshId={refresh.autoRefreshId}
              onAutoRefreshChange={refresh.setAutoRefreshId}
              onRefresh={refresh.refresh}
            />
            <Button onClick={() => setIsSavingAs(true)}>Save dashboard as</Button>
          </SpaceBetween>
        }
      >
        {label}
      </Header>
      <DashboardGrid widgets={widgets} range={range} />
      {isSavingAs && (
        <DashboardNameModal
          header="Save dashboard as"
          submitText="Save"
          initialName={label.replace(/[^0-9A-Za-z_-]/g, '-')}
          isSubmitting={createDashboard.isPending}
          serverError={
            createDashboard.variables &&
            takenNameError(createDashboard.error, createDashboard.variables.name)
          }
          onNameChange={() => createDashboard.reset()}
          onDismiss={() => setIsSavingAs(false)}
          onSubmit={(name) =>
            createDashboard.mutate(
              { name, body: JSON.stringify(body) },
              {
                onSuccess: (dashboard) => {
                  notify({
                    type: 'success',
                    content: `Successfully saved dashboard ${dashboard.name}.`,
                  });
                  navigate(cloudwatchPaths.dashboard(dashboard.name));
                },
                onError: (error) => {
                  if (!takenNameError(error, name)) {
                    reportError(error, `Failed to save dashboard ${name}`);
                  }
                },
              },
            )
          }
        />
      )}
    </SpaceBetween>
  );
}
