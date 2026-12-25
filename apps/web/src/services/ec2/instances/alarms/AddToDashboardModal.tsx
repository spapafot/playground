import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiError } from '../../../../api/client';
import { queryKeys } from '../../../../api/queries';
import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications } from '../../../../shell/notifications';
import { cloudwatchPaths } from '../../../cloudwatch/cloudwatch-paths';
import {
  parseDashboardBody,
  serializeDashboardBody,
} from '../../../cloudwatch/dashboards/dashboard-body';
import { appendWidget, nextWidgetRow } from '../../../cloudwatch/dashboards/dashboard-edits';
import {
  DASHBOARD_NAME_CONSTRAINT,
  dashboardNameError,
  takenNameError,
} from '../../../cloudwatch/dashboards/dashboard-name';
import { dashboardsApi } from '../../../cloudwatch/dashboards/dashboards-api';
import {
  dashboardsQueryKeys,
  useDashboards,
} from '../../../cloudwatch/dashboards/dashboards-queries';
import { createMetricWidgetJson } from '../../../cloudwatch/dashboards/widget-builders';
import type { GraphedMetric } from '../../../cloudwatch/metrics/metrics-types';
import { ActionModal } from '../../network-interfaces/ActionModal';
import { lookupStatusProps } from '../../components/network-select-status';

const NEW_DASHBOARD: SelectProps.Option = { value: '', label: 'Create a new dashboard' };
const WIDGETS_PER_ROW = 2;
const DASHBOARD_COLUMNS = 24;

export interface DashboardGraph {
  title: string;
  metric: GraphedMetric;
}

/** Appends the graphs below the widgets a dashboard has, two in a row. */
export function withGraphs(body: string, graphs: readonly DashboardGraph[]): string {
  const parsed = parseDashboardBody(body);
  if (!parsed.ok) throw new ApiError(0, 'INVALID_DASHBOARD', parsed.error);
  const { otherFields, rawWidgets } = parsed.dashboard;
  let widgets: unknown[] = rawWidgets;
  let row = nextWidgetRow(rawWidgets);
  graphs.forEach(({ title, metric }, index) => {
    const column = index % WIDGETS_PER_ROW;
    if (column === 0) row = nextWidgetRow(widgets);
    const widget = createMetricWidgetJson(
      {
        title,
        view: 'line',
        rows: [{ kind: 'metric', id: 'm1', metric, label: undefined, visible: true }],
        expressions: [],
        gaugeRange: null,
      },
      row,
    );
    widgets = appendWidget(widgets, {
      ...widget,
      x: column * (DASHBOARD_COLUMNS / WIDGETS_PER_ROW),
    });
  });
  return serializeDashboardBody(otherFields, widgets);
}

interface AddToDashboardInput {
  name: string;
  isNew: boolean;
  graphs: readonly DashboardGraph[];
}

async function addToDashboard({ name, isNew, graphs }: AddToDashboardInput): Promise<void> {
  if (isNew) {
    await dashboardsApi.createDashboard({ name, body: withGraphs('{}', graphs) });
    return;
  }
  // The stored body, read again now, so widgets that were added meanwhile stay. A change between
  // this read and the save is refused, and the next try reads the new body.
  const { body } = await dashboardsApi.getDashboard(name);
  await dashboardsApi.saveDashboard(name, withGraphs(body, graphs), body);
}

/** "Add to dashboard" (built without a capture): the graphs go to a CloudWatch dashboard. */
export function AddToDashboardModal({
  graphs,
  onDismiss,
}: {
  graphs: readonly DashboardGraph[];
  onDismiss: () => void;
}) {
  const queryClient = useQueryClient();
  const dashboards = useDashboards();
  const { notify } = useNotifications();
  const [selected, setSelected] = useState<SelectProps.Option>(NEW_DASHBOARD);
  const [newName, setNewName] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const add = useMutation<void, ApiError, AddToDashboardInput>({
    mutationFn: addToDashboard,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: dashboardsQueryKeys.dashboards }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]),
  });
  const isNew = selected === NEW_DASHBOARD;
  const name = isNew ? newName.trim() : (selected.value ?? '');
  const nameError = isNew ? dashboardNameError(name) : undefined;
  const takenError = isNew ? takenNameError(add.error, name) : undefined;

  function submit(): void {
    setIsSubmitted(true);
    if (nameError) return;
    add.mutate(
      { name, isNew, graphs },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: (
              <>
                Successfully added {graphs.length === 1 ? 'the graph' : `${graphs.length} graphs`}{' '}
                to dashboard{' '}
                <RouterLink href={cloudwatchPaths.dashboard(name)} color="inverted">
                  {name}
                </RouterLink>
              </>
            ),
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Add to dashboard"
      confirmLabel="Add to dashboard"
      loading={add.isPending}
      error={takenError ? null : add.error}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField
          label="Dashboard"
          description="Select an existing CloudWatch dashboard, or create a new one."
        >
          <Select
            selectedOption={selected}
            options={[
              NEW_DASHBOARD,
              ...(dashboards.data ?? []).map((dashboard) => ({
                value: dashboard.name,
                label: dashboard.name,
              })),
            ]}
            filteringType="auto"
            {...lookupStatusProps(dashboards, 'Loading dashboards')}
            onChange={({ detail }) => {
              setSelected(detail.selectedOption.value ? detail.selectedOption : NEW_DASHBOARD);
              add.reset();
            }}
          />
        </FormField>
        {isNew && (
          <FormField
            label="Dashboard name"
            constraintText={DASHBOARD_NAME_CONSTRAINT}
            errorText={(isSubmitted ? nameError : undefined) ?? takenError}
          >
            <Input
              value={newName}
              onChange={({ detail }) => {
                setNewName(detail.value);
                add.reset();
              }}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ActionModal>
  );
}
