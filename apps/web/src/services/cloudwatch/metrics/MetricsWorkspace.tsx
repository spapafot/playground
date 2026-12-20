import Button from '@cloudscape-design/components/button';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import type { GraphTimeRange } from '../time-range/graph-time-range';
import { MetricGraphPanel } from './MetricGraphPanel';
import {
  DEFAULT_PERIOD_SECONDS,
  DEFAULT_STATISTIC,
  GRAPH_PERIODS,
  STATISTIC_OPTIONS,
  periodOption,
  periodOptions,
} from './metrics-format';
import { describeMetric, metricKey, metricLabels } from './metrics-model';
import type { GraphedMetric, MetricSummary } from './metrics-types';
import { BROWSE_TAB, useBrowseTab } from './use-browse-tab';

const GRAPHED_TAB = 'graphed';

interface MetricsWorkspaceProps {
  graphedMetrics: readonly GraphedMetric[];
  onGraphedMetricsChange: (metrics: GraphedMetric[]) => void;
  selectionType: 'multi' | 'single';
  range: GraphTimeRange;
  onRangeChange: (range: GraphTimeRange) => void;
  graphAriaLabel: string;
}

/** Keeps the statistic and period of metrics that stay selected; new ones get the defaults. */
export function toGraphedMetrics(
  selected: readonly MetricSummary[],
  current: readonly GraphedMetric[],
): GraphedMetric[] {
  const currentByKey = new Map(current.map((metric) => [metricKey(metric), metric]));
  return selected.map(
    (metric) =>
      currentByKey.get(metricKey(metric)) ?? {
        ...metric,
        stat: DEFAULT_STATISTIC,
        period: DEFAULT_PERIOD_SECONDS,
      },
  );
}

function statisticOption(stat: string) {
  return STATISTIC_OPTIONS.find((option) => option.value === stat) ?? { value: stat, label: stat };
}

/**
 * The graph with its "Browse" and "Graphed metrics" tabs, shared by the alarm wizard's Select
 * metric dialog and the dashboard widget editor. The Metrics page adds math, queries, options and
 * source in ClassicMetricsWorkspace.
 */
export function MetricsWorkspace({
  graphedMetrics,
  onGraphedMetricsChange,
  selectionType,
  range,
  onRangeChange,
  graphAriaLabel,
}: MetricsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState(BROWSE_TAB);
  const browseTab = useBrowseTab({
    selectionType,
    selectedMetrics: graphedMetrics,
    onSelectionChange: (selected) =>
      onGraphedMetricsChange(toGraphedMetrics(selected, graphedMetrics)),
  });
  const labels = metricLabels(graphedMetrics);

  function updateMetric(index: number, changes: Partial<GraphedMetric>): void {
    onGraphedMetricsChange(
      graphedMetrics.map((metric, metricIndex) =>
        metricIndex === index ? { ...metric, ...changes } : metric,
      ),
    );
  }

  const graphedTable = (
    <Table
      items={graphedMetrics.map((metric, index) => ({ metric, index }))}
      trackBy={({ metric }) => metricKey(metric)}
      variant="embedded"
      ariaLabels={{ tableLabel: 'Graphed metrics' }}
      empty={
        <EmptyState
          title="No graphed metrics"
          description="Select metrics on the Browse tab to graph them."
        />
      }
      columnDefinitions={[
        { id: 'label', header: 'Label', cell: ({ index }) => labels[index], isRowHeader: true },
        { id: 'details', header: 'Details', cell: ({ metric }) => describeMetric(metric) },
        {
          id: 'statistic',
          header: 'Statistic',
          cell: ({ metric, index }) => (
            <Select
              selectedOption={statisticOption(metric.stat)}
              options={STATISTIC_OPTIONS}
              ariaLabel={`Statistic of ${labels[index]}`}
              expandToViewport
              onChange={({ detail }) =>
                updateMetric(index, { stat: detail.selectedOption.value ?? DEFAULT_STATISTIC })
              }
            />
          ),
        },
        {
          id: 'period',
          header: 'Period',
          cell: ({ metric, index }) => (
            <Select
              selectedOption={periodOption(metric.period)}
              options={periodOptions(GRAPH_PERIODS)}
              ariaLabel={`Period of ${labels[index]}`}
              expandToViewport
              onChange={({ detail }) =>
                updateMetric(index, { period: Number(detail.selectedOption.value) })
              }
            />
          ),
        },
        {
          id: 'actions',
          header: 'Actions',
          cell: ({ index }) => (
            <Button
              variant="icon"
              iconName="remove"
              ariaLabel={`Remove ${labels[index]}`}
              onClick={() =>
                onGraphedMetricsChange(
                  graphedMetrics.filter((_metric, metricIndex) => metricIndex !== index),
                )
              }
            />
          ),
        },
      ]}
    />
  );

  return (
    <SpaceBetween size="l">
      <MetricGraphPanel
        metrics={graphedMetrics}
        range={range}
        onRangeChange={onRangeChange}
        ariaLabel={graphAriaLabel}
      />
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => setActiveTab(detail.activeTabId)}
        tabs={[
          browseTab,
          {
            id: GRAPHED_TAB,
            label:
              graphedMetrics.length > 0
                ? `Graphed metrics (${graphedMetrics.length})`
                : 'Graphed metrics',
            content: graphedTable,
          },
        ]}
      />
    </SpaceBetween>
  );
}
