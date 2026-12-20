import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { JsonEditor } from '../../../components/JsonEditor';
import { isMetricsInsightsQuery } from '../dashboards/metric-widget';
import { useMetrics } from './metrics-queries';
import { createMetricCatalog } from './query-studio/metric-catalog';
import { MetricsInsightsBuilder } from './query-studio/MetricsInsightsBuilder';
import {
  buildInsightsSql,
  validateInsightsQuery,
  type InsightsQuery,
} from './query-studio/metrics-insights-sql';

const EDITOR_HEIGHT_PX = 160;
/** GetMetricData takes expressions of up to 2,048 characters. */
const MAX_SQL_LENGTH = 2048;

type QueryMode = 'builder' | 'editor';

interface AddQueryModalProps {
  /** The builder's starting point; "Graph with SQL" fills in the Browse tab's view. */
  initialQuery: InsightsQuery;
  onAdd: (sql: string, label: string) => void;
  onDismiss: () => void;
}

function editorError(sql: string): string | null {
  if (sql === '') return 'Enter a query.';
  if (!isMetricsInsightsQuery(sql)) return 'A Metrics Insights query starts with SELECT.';
  return sql.length > MAX_SQL_LENGTH
    ? `Queries can have up to ${MAX_SQL_LENGTH.toLocaleString('en-US')} characters.`
    : null;
}

/**
 * Add query > Metrics Insights query (built without a capture): the Query Studio builder or a
 * SQL editor, and a label. The query becomes a row of the Graphed metrics tab.
 */
export function AddQueryModal({ initialQuery, onAdd, onDismiss }: AddQueryModalProps) {
  const metrics = useMetrics();
  const catalog = useMemo(() => createMetricCatalog(metrics.data ?? []), [metrics.data]);
  const [mode, setMode] = useState<QueryMode>('builder');
  const [builder, setBuilder] = useState(initialQuery);
  const [sql, setSql] = useState('');
  const [label, setLabel] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const builderErrors = isSubmitted ? validateInsightsQuery(builder) : {};
  const sqlError = isSubmitted && mode === 'editor' ? editorError(sql.trim()) : null;
  const isBuilderComplete = builder.namespace !== '' && builder.metricName !== '';

  function changeMode(next: QueryMode): void {
    // The builder can't read SQL, so only the builder's query moves to the editor
    if (next === 'editor' && sql.trim() === '' && isBuilderComplete) {
      setSql(buildInsightsSql(builder));
    }
    setMode(next);
    setIsSubmitted(false);
  }

  function submit(): void {
    setIsSubmitted(true);
    if (mode === 'builder') {
      if (Object.keys(validateInsightsQuery(builder)).length > 0) return;
      onAdd(buildInsightsSql(builder), label.trim());
      return;
    }
    if (editorError(sql.trim()) !== null) return;
    onAdd(sql.trim(), label.trim());
  }

  return (
    <Modal
      visible
      size="large"
      header="Add Metrics Insights query"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submit}>
              Add query
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <SegmentedControl
          label="Query mode"
          selectedId={mode}
          options={[
            { id: 'builder', text: 'Builder' },
            { id: 'editor', text: 'Editor' },
          ]}
          onChange={({ detail }) =>
            changeMode(detail.selectedId === 'editor' ? 'editor' : 'builder')
          }
        />
        {mode === 'builder' ? (
          <SpaceBetween size="m">
            <MetricsInsightsBuilder
              query={builder}
              onChange={setBuilder}
              errors={builderErrors}
              catalog={catalog}
              isLoadingMetrics={metrics.isPending}
            />
            {isBuilderComplete && (
              <FormField label="SQL">
                <Box variant="code">{buildInsightsSql(builder)}</Box>
              </FormField>
            )}
          </SpaceBetween>
        ) : (
          <FormField
            label="SQL query"
            description='A Metrics Insights SELECT statement, for example SELECT AVG(CPUUtilization) FROM "AWS/EC2" GROUP BY InstanceId.'
            errorText={sqlError}
          >
            <JsonEditor
              value={sql}
              language="sql"
              ariaLabel="SQL query"
              height={EDITOR_HEIGHT_PX}
              onChange={setSql}
            />
          </FormField>
        )}
        <FormField
          label={
            <>
              Label - <i>optional</i>
            </>
          }
          description="Grouped queries label each series with its dimension values when this is empty."
        >
          <Input
            value={label}
            ariaLabel="Query label"
            onChange={({ detail }) => setLabel(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
