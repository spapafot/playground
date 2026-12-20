import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { MetricGraphPanel } from '../../metrics/MetricGraphPanel';
import { ALARM_PERIODS, periodOption, periodOptions } from '../../metrics/metrics-format';
import { useMetrics } from '../../metrics/metrics-queries';
import { createMetricCatalog } from '../../metrics/query-studio/metric-catalog';
import { MetricsInsightsBuilder } from '../../metrics/query-studio/MetricsInsightsBuilder';
import { buildInsightsSql } from '../../metrics/query-studio/metrics-insights-sql';
import { relativeRange, type GraphTimeRange } from '../../time-range/graph-time-range';
import { describeAlarmTrigger } from '../alarm-format';
import {
  alarmQuerySql,
  isGroupedQuery,
  previewQueries,
  type AlarmQueryValues,
  type QueryEditorMode,
} from './alarm-query-model';
import {
  parseThreshold,
  type AlarmWizardValues,
  type MetricStepErrors,
} from './create-alarm-model';

const PREVIEW_RANGE = relativeRange('3h');
const PREVIEW_HEIGHT = 220;
const EDITOR_HEIGHT = 120;

interface InsightsQueryContainerProps {
  values: AlarmWizardValues;
  errors: MetricStepErrors;
  onChange: (changes: Partial<AlarmWizardValues>) => void;
}

/**
 * The Metrics Insights query of an alarm (built without a capture): the Query Studio builder or
 * SQL editor, a label, the period and a preview of the series the alarm watches.
 */
export function InsightsQueryContainer({ values, errors, onChange }: InsightsQueryContainerProps) {
  const metrics = useMetrics();
  const catalog = useMemo(() => createMetricCatalog(metrics.data ?? []), [metrics.data]);
  const [previewRange, setPreviewRange] = useState<GraphTimeRange>(PREVIEW_RANGE);
  const { query } = values;
  const sql = alarmQuerySql(query);
  const queries = previewQueries(query, values.period);
  const threshold = parseThreshold(values.thresholdText);
  const datapoints = Number(values.datapointsToAlarmText) || 1;
  const periods = Number(values.evaluationPeriodsText) || 1;
  const trigger = describeAlarmTrigger(
    values.comparisonOperator,
    datapoints,
    values.period,
    periods,
  );

  function changeQuery(changes: Partial<AlarmQueryValues>): void {
    onChange({ query: { ...query, ...changes } });
  }

  function changeMode(mode: QueryEditorMode): void {
    // The builder can't read SQL, so only the builder's query moves to the editor
    const { namespace, metricName } = query.builder;
    const carried = mode === 'editor' && namespace !== '' && metricName !== '';
    changeQuery({ mode, ...(carried ? { sql: buildInsightsSql(query.builder) } : {}) });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The alarm compares the series the query returns with the threshold. A query with GROUP BY returns one series per group: the alarm goes into ALARM when any group crosses the threshold."
        >
          Metrics Insights query
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SegmentedControl
          label="Query mode"
          selectedId={query.mode}
          options={[
            { id: 'builder', text: 'Builder' },
            { id: 'editor', text: 'Editor' },
          ]}
          onChange={({ detail }) => changeMode(detail.selectedId as QueryEditorMode)}
        />
        {query.mode === 'builder' ? (
          <SpaceBetween size="m">
            <MetricsInsightsBuilder
              query={query.builder}
              onChange={(builder) => changeQuery({ builder })}
              errors={{
                namespace: errors.queryNamespace,
                metricName: errors.queryMetricName,
                limit: errors.queryLimit,
              }}
              catalog={catalog}
              isLoadingMetrics={metrics.isPending}
            />
            {queries.length > 0 ? (
              <FormField label="SQL">
                <Box variant="code">{sql}</Box>
              </FormField>
            ) : null}
          </SpaceBetween>
        ) : (
          <FormField
            label="SQL query"
            description='A Metrics Insights SELECT statement, for example SELECT AVG(Latency) FROM "Playground/orders" GROUP BY Api.'
            errorText={errors.sql}
          >
            <JsonEditor
              value={query.sql}
              language="sql"
              ariaLabel="SQL query"
              height={EDITOR_HEIGHT}
              onChange={(sqlText) => changeQuery({ sql: sqlText })}
            />
          </FormField>
        )}
        <ColumnLayout columns={2}>
          <FormField
            label={
              <>
                Label - <i>optional</i>
              </>
            }
            description="The name of the series on the graphs."
            errorText={errors.queryLabel}
          >
            <Input
              value={query.label}
              ariaLabel="Query label"
              onChange={({ detail }) => changeQuery({ label: detail.value })}
            />
          </FormField>
          <FormField label="Period" description="How much data each evaluated datapoint covers.">
            <Select
              selectedOption={periodOption(values.period)}
              options={periodOptions(ALARM_PERIODS)}
              ariaLabel="Period"
              onChange={({ detail }) => onChange({ period: Number(detail.selectedOption.value) })}
            />
          </FormField>
        </ColumnLayout>
        {queries.length > 0 ? (
          <MetricGraphPanel
            metrics={[]}
            queries={queries}
            range={previewRange}
            onRangeChange={setPreviewRange}
            title="Preview"
            headerVariant="h3"
            description={
              // Each group of a GROUP BY query is graded on its own line
              isGroupedQuery(sql) ? trigger.replace('the blue line', "any group's line") : trigger
            }
            ariaLabel="Alarm query preview chart"
            thresholds={
              threshold === null ? [] : [{ label: `Threshold ${threshold}`, value: threshold }]
            }
            height={PREVIEW_HEIGHT}
          />
        ) : null}
      </SpaceBetween>
    </Container>
  );
}
