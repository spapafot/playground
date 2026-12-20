import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../../../config';
import { alarmPaths } from '../../../alarms/alarm-paths';
import { cloudwatchPaths } from '../../../cloudwatch-paths';
import { useDeleteMetricFilter, useMetricFilters } from './log-settings-queries';
import type { MetricFilter } from './log-settings-types';

function formatDimensions(dimensions: Record<string, string>): string {
  const entries = Object.entries(dimensions);
  return entries.length > 0
    ? entries.map(([name, value]) => `${name} = ${value}`).join(', ')
    : EMPTY_VALUE;
}

/**
 * Create alarm with the filter's metric. A filter with dimensions publishes one metric per
 * dimension value, so its alarm starts with choosing that metric.
 */
function createAlarmPath(filter: MetricFilter): string {
  return Object.keys(filter.dimensions).length > 0
    ? cloudwatchPaths.createAlarm
    : alarmPaths.createAlarmForMetric(filter.metricNamespace, filter.metricName);
}

export function MetricFiltersTab({ logGroupName }: { logGroupName: string }) {
  const navigate = useNavigate();
  const query = useMetricFilters(logGroupName);
  const deletion = useDeleteMetricFilter(logGroupName);
  const [deleting, setDeleting] = useState<string | null>(null);
  const createButton = (
    <Button onClick={() => navigate(cloudwatchPaths.createMetricFilter(logGroupName))}>
      Create metric filter
    </Button>
  );

  return (
    <>
      <ResourceTable<MetricFilter>
        title="Metric filters"
        variant="container"
        query={query}
        isSelectable
        getKey={(filter) => filter.name}
        getName={(filter) => filter.name}
        getSearchTexts={(filter) => [filter.name, filter.filterPattern, filter.metricName]}
        emptyTitle="No metric filters"
        emptyDescription="Metric filters turn matching log events into metric data points."
        emptyAction={createButton}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Filter name',
            cell: (filter) => filter.name,
            sortingField: 'name',
          },
          {
            id: 'pattern',
            header: 'Filter pattern',
            cell: (filter) => filter.filterPattern || EMPTY_VALUE,
          },
          {
            id: 'metric',
            header: 'Metric',
            cell: (filter) => `${filter.metricNamespace} / ${filter.metricName}`,
          },
          { id: 'value', header: 'Metric value', cell: (filter) => filter.metricValue },
          {
            id: 'default',
            header: 'Default value',
            cell: (filter) => (filter.defaultValue === null ? EMPTY_VALUE : filter.defaultValue),
          },
          { id: 'unit', header: 'Unit', cell: (filter) => filter.unit ?? EMPTY_VALUE },
          {
            id: 'dimensions',
            header: 'Dimensions',
            cell: (filter) => formatDimensions(filter.dimensions),
          },
        ]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() =>
                selected && navigate(cloudwatchPaths.editMetricFilter(logGroupName, selected.name))
              }
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => selected && setDeleting(selected.name)}>
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(createAlarmPath(selected))}
            >
              Create alarm
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="metric filter"
          name={deleting}
          deletion={deletion}
          variables={{ name: deleting }}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}
