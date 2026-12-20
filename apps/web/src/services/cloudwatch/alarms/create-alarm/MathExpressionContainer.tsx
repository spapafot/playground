import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { STATISTIC_NAMES } from '../../metrics/metrics-format';
import type { MetricSummary } from '../../metrics/metrics-types';
import type { AlarmMathMetric } from '../alarms-types';
import { createMathValues, MATH_EXPRESSION_ID, type MathValues } from './alarm-evaluation-model';
import type { MetricStepErrors } from './create-alarm-model';

const STATISTIC_OPTIONS = STATISTIC_NAMES.map((name) => ({ value: name }));

function describeMetric(metric: MetricSummary): string {
  const dimensions = metric.dimensions.map((dimension) => `${dimension.name}: ${dimension.value}`);
  return [`${metric.namespace} ${metric.metricName}`, ...dimensions].join(', ');
}

interface MetricRow {
  id: string;
  metric: MetricSummary;
  statistic: string;
  /** The alarm's own metric takes its statistic from the Metric container. */
  isMain: boolean;
}

interface MathExpressionContainerProps {
  math: MathValues | null;
  /** The metric chosen with Select metric, which the expression knows by `mainMetricId`. */
  mainMetric: MetricSummary;
  mainStatistic: string;
  errors: MetricStepErrors;
  onChange: (math: MathValues | null) => void;
  /** Opens Select metric to add a metric the expression can use. */
  onAddMetric: () => void;
}

/**
 * Metric math for the alarm (built without a capture; the console builds it in Select metric's
 * Graphed metrics tab): the alarm compares the expression with its threshold, and the metrics
 * only feed the expression.
 */
export function MathExpressionContainer({
  math,
  mainMetric,
  mainStatistic,
  errors,
  onChange,
  onAddMetric,
}: MathExpressionContainerProps) {
  if (!math) {
    return (
      <Container
        header={
          <Header
            variant="h2"
            description="Alarm on an expression over this metric and others, for example m1 * 100 / m2."
            actions={<Button onClick={() => onChange(createMathValues())}>Add math</Button>}
          >
            Math expression - <i>optional</i>
          </Header>
        }
      />
    );
  }

  function changeMath(changes: Partial<MathValues>): void {
    if (math) onChange({ ...math, ...changes });
  }

  function changeOtherMetric(id: string, changes: Partial<AlarmMathMetric>): void {
    changeMath({
      otherMetrics: (math?.otherMetrics ?? []).map((metric) =>
        metric.id === id ? { ...metric, ...changes } : metric,
      ),
    });
  }

  const rows: MetricRow[] = [
    { id: math.mainMetricId, metric: mainMetric, statistic: mainStatistic, isMain: true },
    ...math.otherMetrics.map((metric) => ({
      id: metric.id,
      metric,
      statistic: metric.statistic,
      isMain: false,
    })),
  ];

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`The alarm compares the expression (${MATH_EXPRESSION_ID}) with the threshold. Every metric uses the alarm's period.`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => onChange(null)}>Remove math</Button>
              <Button onClick={onAddMetric}>Add metric</Button>
            </SpaceBetween>
          }
        >
          Math expression
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Expression"
          constraintText="Use the IDs below, for example m1 * 100 or m1 + m2, and functions such as SUM(METRICS())."
          errorText={errors.expression}
          stretch
        >
          <Input
            value={math.expression}
            onChange={({ detail }) => changeMath({ expression: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Label - <i>optional</i>
            </>
          }
        >
          <Input
            value={math.label}
            onChange={({ detail }) => changeMath({ label: detail.value })}
          />
        </FormField>
        <FormField label="Metrics" errorText={errors.mathMetrics} stretch>
          <Table
            items={rows}
            trackBy="id"
            variant="embedded"
            contentDensity="compact"
            ariaLabels={{ tableLabel: 'Metrics of the expression' }}
            columnDefinitions={[
              { id: 'id', header: 'ID', cell: (row) => row.id, isRowHeader: true },
              { id: 'metric', header: 'Metric', cell: (row) => describeMetric(row.metric) },
              {
                id: 'statistic',
                header: 'Statistic',
                cell: (row) =>
                  row.isMain ? (
                    <Box>{row.statistic}</Box>
                  ) : (
                    <Autosuggest
                      value={row.statistic}
                      options={STATISTIC_OPTIONS}
                      ariaLabel={`Statistic of ${row.id}`}
                      enteredTextLabel={(value) => `Use: "${value}"`}
                      expandToViewport
                      onChange={({ detail }) =>
                        changeOtherMetric(row.id, { statistic: detail.value })
                      }
                    />
                  ),
              },
              {
                id: 'remove',
                header: 'Actions',
                cell: (row) =>
                  row.isMain ? (
                    <Box color="text-body-secondary">The alarm&apos;s metric</Box>
                  ) : (
                    <Button
                      variant="inline-link"
                      ariaLabel={`Remove ${row.id}`}
                      onClick={() =>
                        changeMath({
                          otherMetrics: math.otherMetrics.filter((metric) => metric.id !== row.id),
                        })
                      }
                    >
                      Remove
                    </Button>
                  ),
              },
            ]}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
