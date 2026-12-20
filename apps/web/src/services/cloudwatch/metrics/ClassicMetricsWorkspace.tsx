import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useMemo, useState } from 'react';

import type { GraphTimeRange } from '../time-range/graph-time-range';
import { AddQueryModal } from './AddQueryModal';
import {
  addExpression,
  graphQueries,
  graphTitle,
  graphedMetrics,
  withMetrics,
  type ClassicGraph,
} from './classic-graph';
import { ClassicGraphChart } from './ClassicGraphChart';
import { DataSourceQueryTab } from './DataSourceQueryTab';
import { GraphedMetricsTable } from './GraphedMetricsTable';
import { GraphOptionsTab } from './GraphOptionsTab';
import { GraphSourceTab } from './GraphSourceTab';
import { insightsQueryFor, searchExpression } from './graph-expressions';
import { MetricGraphPanel } from './MetricGraphPanel';
import { useSharedMetricUnit } from './metrics-queries';
import { toGraphedMetrics } from './MetricsWorkspace';
import { createInsightsQuery, type InsightsQuery } from './query-studio/metrics-insights-sql';
import { BROWSE_TAB, useBrowseTab, type BrowseView } from './use-browse-tab';

const MULTI_SOURCE_TAB = 'multi-source';
const GRAPHED_TAB = 'graphed';
const OPTIONS_TAB = 'options';
const SOURCE_TAB = 'source';
const GRAPH_ARIA_LABEL = 'Metrics graph';

interface ClassicMetricsWorkspaceProps {
  graph: ClassicGraph;
  onGraphChange: (graph: ClassicGraph) => void;
  range: GraphTimeRange;
  onRangeChange: (range: GraphTimeRange) => void;
}

/**
 * Metrics > Classic metrics: the graph in its view, then the Browse, Multi source query, Graphed
 * metrics, Options and Source tabs.
 */
export function ClassicMetricsWorkspace({
  graph,
  onGraphChange,
  range,
  onRangeChange,
}: ClassicMetricsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState(BROWSE_TAB);
  const [queryDraft, setQueryDraft] = useState<InsightsQuery | null>(null);
  const metrics = graphedMetrics(graph);
  const queries = useMemo(() => graphQueries(graph), [graph]);
  // Math, SEARCH and queries change or mix units, so only a graph of metrics alone shows one
  const unitMetrics = graph.expressions.some((expression) => expression.visible)
    ? []
    : graph.rows.filter((row) => row.visible).map((row) => row.metric);
  const unit = useSharedMetricUnit(range, unitMetrics);
  const rowCount = graph.expressions.length + graph.rows.length;

  function addRow(expression: string, label = ''): void {
    onGraphChange(addExpression(graph, expression, label));
    setActiveTab(GRAPHED_TAB);
  }

  function renderBrowseActions(view: BrowseView) {
    const search = searchExpression(view.location, view.searchText);
    return (
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          onClick={() =>
            setQueryDraft(insightsQueryFor(view.metrics, view.location, view.searchText))
          }
        >
          Graph with SQL
        </Button>
        <Button
          disabled={search === null}
          disabledReason={
            view.searchText.includes("'")
              ? 'A search can’t hold a single quote.'
              : 'Open a namespace or enter a search first.'
          }
          onClick={() => {
            if (search !== null) addRow(search);
          }}
        >
          Graph search
        </Button>
      </SpaceBetween>
    );
  }

  const browseTab = useBrowseTab({
    selectionType: 'multi',
    selectedMetrics: metrics,
    onSelectionChange: (selected) =>
      onGraphChange(withMetrics(graph, toGraphedMetrics(selected, metrics))),
    renderActions: renderBrowseActions,
  });

  return (
    <SpaceBetween size="l">
      <MetricGraphPanel
        metrics={metrics}
        queries={queries}
        range={range}
        onRangeChange={onRangeChange}
        ariaLabel={GRAPH_ARIA_LABEL}
        title={graphTitle(graph)}
        renderChart={(result) => (
          <ClassicGraphChart
            result={result}
            view={graph.view}
            yAxis={graph.yAxis}
            hideLegend={graph.legend === 'hidden'}
            unit={unit}
            ariaLabel={GRAPH_ARIA_LABEL}
          />
        )}
      />
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => setActiveTab(detail.activeTabId)}
        tabs={[
          browseTab,
          {
            id: MULTI_SOURCE_TAB,
            label: 'Multi source query',
            content: (
              <DataSourceQueryTab
                onAdd={(query) => {
                  const next = addExpression(graph, query.expression, query.label);
                  onGraphChange({
                    ...next,
                    expressions: next.expressions.map((expression, index) =>
                      index === next.expressions.length - 1
                        ? { ...expression, period: query.period }
                        : expression,
                    ),
                  });
                  setActiveTab(GRAPHED_TAB);
                }}
              />
            ),
          },
          {
            id: GRAPHED_TAB,
            label: rowCount > 0 ? `Graphed metrics (${rowCount})` : 'Graphed metrics',
            content: (
              <GraphedMetricsTable
                graph={graph}
                onChange={onGraphChange}
                onAddQuery={() => setQueryDraft(createInsightsQuery())}
              />
            ),
          },
          {
            id: OPTIONS_TAB,
            label: 'Options',
            content: <GraphOptionsTab graph={graph} onChange={onGraphChange} />,
          },
          {
            id: SOURCE_TAB,
            label: 'Source',
            content: <GraphSourceTab graph={graph} onChange={onGraphChange} />,
          },
        ]}
      />
      {queryDraft && (
        <AddQueryModal
          initialQuery={queryDraft}
          onDismiss={() => setQueryDraft(null)}
          onAdd={(sql, label) => {
            setQueryDraft(null);
            addRow(sql, label);
          }}
        />
      )}
    </SpaceBetween>
  );
}
