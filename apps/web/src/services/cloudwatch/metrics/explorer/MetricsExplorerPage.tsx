import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { MetricChart } from '../../../../components/MetricChart';
import {
  graphTimeWindow,
  relativeRange,
  type GraphTimeRange,
} from '../../time-range/graph-time-range';
import { GraphTimeRangeControl } from '../../time-range/GraphTimeRangeControl';
import { useMetricQueries, useMetrics } from '../metrics-queries';
import { createMetricCatalog, toOptions } from '../query-studio/metric-catalog';
import {
  INSIGHTS_STATISTIC_LABELS,
  INSIGHTS_STATISTICS,
  type InsightsStatistic,
} from '../query-studio/metrics-insights-sql';
import {
  buildExplorerGraphs,
  createExplorerSettings,
  isComplete,
  isWaitingForOwnSeries,
  MAX_SPLIT_GRAPHS,
  seriesOfGraph,
  splitValues,
  type ExplorerFilter,
  type ExplorerSettings,
} from './explorer-model';

const DEFAULT_RANGE = relativeRange('3h');
const NONE = '';
const STATISTIC_OPTIONS = INSIGHTS_STATISTICS.map((statistic) => ({
  value: statistic,
  label: INSIGHTS_STATISTIC_LABELS[statistic],
}));
const EMPTY_FILTER: ExplorerFilter = { key: '', value: '' };
const SPLIT_COLUMNS = 2;

function optionFor(value: string, emptyLabel?: string): { value: string; label: string } | null {
  if (value) return { value, label: value };
  return emptyLabel ? { value: NONE, label: emptyLabel } : null;
}

/** Metrics > Explorer (built without a capture), drawn with Metrics Insights queries. */
export function MetricsExplorerPage() {
  const metrics = useMetrics();
  const catalog = useMemo(() => createMetricCatalog(metrics.data ?? []), [metrics.data]);
  const [settings, setSettings] = useState<ExplorerSettings>(createExplorerSettings);
  const [range, setRange] = useState<GraphTimeRange>(DEFAULT_RANGE);
  const keys = catalog.dimensionKeys(settings.namespace, settings.metricName);
  const values = useMemo(() => splitValues(settings, metrics.data ?? []), [settings, metrics.data]);
  const period = graphTimeWindow(range).period;
  const graphs = useMemo(
    () => buildExplorerGraphs(settings, values, period),
    [settings, values, period],
  );
  const queries = useMemo(() => graphs.map((graph) => graph.query), [graphs]);
  const result = useMetricQueries(range, queries);
  const now = new Date();

  function change(changes: Partial<ExplorerSettings>): void {
    setSettings((current) => ({ ...current, ...changes }));
  }

  function changeFilter(index: number, changes: Partial<ExplorerFilter>): void {
    change({
      filters: settings.filters.map((filter, filterIndex) =>
        filterIndex === index ? { ...filter, ...changes } : filter,
      ),
    });
  }

  const keyOptions = (emptyLabel: string) => [
    { value: NONE, label: emptyLabel },
    ...toOptions(keys),
  ];

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Graph one metric across its dimensions: filter it, aggregate it and split it into several graphs."
        >
          Explorer
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Metric</Header>}>
          <SpaceBetween size="l">
            <ColumnLayout columns={3}>
              <FormField label="Namespace">
                <Select
                  selectedOption={optionFor(settings.namespace)}
                  options={toOptions(catalog.namespaces)}
                  placeholder="Choose a namespace"
                  filteringType="auto"
                  statusType={metrics.isPending ? 'loading' : 'finished'}
                  loadingText="Loading metrics"
                  empty="No metrics"
                  onChange={({ detail }) =>
                    setSettings({
                      ...createExplorerSettings(),
                      statistic: settings.statistic,
                      namespace: detail.selectedOption.value ?? '',
                    })
                  }
                />
              </FormField>
              <FormField label="Metric name">
                <Select
                  selectedOption={optionFor(settings.metricName)}
                  options={toOptions(catalog.metricNames(settings.namespace))}
                  placeholder="Choose a metric"
                  filteringType="auto"
                  disabled={!settings.namespace}
                  empty="No metrics"
                  onChange={({ detail }) =>
                    change({
                      metricName: detail.selectedOption.value ?? '',
                      filters: [],
                      aggregateBy: NONE,
                      splitBy: NONE,
                    })
                  }
                />
              </FormField>
              <FormField label="Statistic">
                <Select
                  selectedOption={
                    STATISTIC_OPTIONS.find((option) => option.value === settings.statistic) ?? null
                  }
                  options={STATISTIC_OPTIONS}
                  onChange={({ detail }) =>
                    change({ statistic: detail.selectedOption.value as InsightsStatistic })
                  }
                />
              </FormField>
            </ColumnLayout>
            <FormField label="From" description="Only the metrics with these dimension values.">
              <AttributeEditor<ExplorerFilter>
                items={settings.filters}
                addButtonText="Add filter"
                removeButtonText="Remove"
                empty="All metrics with this name."
                disableAddButton={keys.length === 0}
                onAddButtonClick={() => change({ filters: [...settings.filters, EMPTY_FILTER] })}
                onRemoveButtonClick={({ detail }) =>
                  change({
                    filters: settings.filters.filter(
                      (_filter, index) => index !== detail.itemIndex,
                    ),
                  })
                }
                definition={[
                  {
                    label: 'Dimension',
                    control: (filter, index) => (
                      <Select
                        selectedOption={optionFor(filter.key)}
                        options={toOptions(keys)}
                        placeholder="Choose a dimension"
                        onChange={({ detail }) =>
                          changeFilter(index, { key: detail.selectedOption.value ?? '', value: '' })
                        }
                      />
                    ),
                  },
                  {
                    label: 'Value',
                    control: (filter, index) => (
                      <Select
                        selectedOption={optionFor(filter.value)}
                        options={toOptions(
                          catalog.dimensionValues(
                            settings.namespace,
                            settings.metricName,
                            filter.key,
                          ),
                        )}
                        placeholder="Choose a value"
                        disabled={!filter.key}
                        filteringType="auto"
                        onChange={({ detail }) =>
                          changeFilter(index, { value: detail.selectedOption.value ?? '' })
                        }
                      />
                    ),
                  },
                ]}
              />
            </FormField>
            <ColumnLayout columns={2}>
              <FormField label="Aggregate by" description="One line for each value of a dimension.">
                <Select
                  selectedOption={optionFor(settings.aggregateBy, 'Across all metrics')}
                  options={keyOptions('Across all metrics')}
                  disabled={keys.length === 0}
                  onChange={({ detail }) =>
                    change({ aggregateBy: detail.selectedOption.value ?? NONE })
                  }
                />
              </FormField>
              <FormField
                label="Split by"
                description={`One graph for each value of a dimension, up to ${MAX_SPLIT_GRAPHS}.`}
              >
                <Select
                  selectedOption={optionFor(settings.splitBy, 'No split')}
                  options={keyOptions('No split')}
                  disabled={keys.length === 0}
                  onChange={({ detail }) =>
                    change({ splitBy: detail.selectedOption.value ?? NONE })
                  }
                />
              </FormField>
            </ColumnLayout>
          </SpaceBetween>
        </Container>

        <Container
          header={
            <Header
              variant="h2"
              counter={graphs.length > 1 ? `(${graphs.length})` : undefined}
              actions={<GraphTimeRangeControl value={range} onChange={setRange} />}
            >
              Graphs
            </Header>
          }
        >
          {!isComplete(settings) ? (
            <Box textAlign="center" color="text-body-secondary">
              Choose a namespace and a metric to graph it.
            </Box>
          ) : (
            <SpaceBetween size="m">
              {result.error && (
                <Alert type="error" header="The metric could not be graphed">
                  {result.error.message}
                </Alert>
              )}
              {settings.splitBy !== '' && values.length > MAX_SPLIT_GRAPHS && (
                <Alert type="info">
                  Showing the first {MAX_SPLIT_GRAPHS} of {values.length} values of{' '}
                  {settings.splitBy}. Add a filter under From to see the others.
                </Alert>
              )}
              {graphs.length === 0 && (
                <Box textAlign="center" color="text-body-secondary">
                  No metrics have a value for {settings.splitBy}.
                </Box>
              )}
              <ColumnLayout columns={graphs.length > 1 ? SPLIT_COLUMNS : 1}>
                {graphs.map((graph) => {
                  const ownSeries = seriesOfGraph(graph, result.data?.series ?? []);
                  return (
                    <SpaceBetween key={graph.id} size="xs">
                      <Box variant="h3">{graph.title}</Box>
                      <MetricChart
                        series={ownSeries}
                        startTime={result.data?.startTime ?? now}
                        endTime={result.data?.endTime ?? now}
                        status={
                          isWaitingForOwnSeries(result, ownSeries)
                            ? 'loading'
                            : result.error
                              ? 'error'
                              : 'finished'
                        }
                        errorText={result.error?.message}
                        ariaLabel={graph.title}
                      />
                    </SpaceBetween>
                  );
                })}
              </ColumnLayout>
            </SpaceBetween>
          )}
        </Container>
      </SpaceBetween>
    </ContentLayout>
  );
}
