import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { MetricGraphPanel } from '../../metrics/MetricGraphPanel';
import {
  ALARM_PERIODS,
  STATISTIC_NAMES,
  periodOption,
  periodOptions,
} from '../../metrics/metrics-format';
import { describeAlarmTrigger, describeAnomalyTrigger } from '../alarm-format';
import { LOG_ALARM_ACTION_KINDS } from '../actions/alarm-actions-model';
import { LogQueryStep } from '../log-alarms/LogQueryStep';
import { AnomalyThresholdFields, EvaluationFields, StaticThresholdFields } from './ConditionFields';
import {
  isAnomalyThreshold,
  parseThreshold,
  type ThresholdType,
  toGraphedMetric,
  type AlarmDataSource,
  type AlarmWizardValues,
  type MetricStepErrors,
} from './create-alarm-model';
import { SelectMetricModal } from './SelectMetricModal';

import './create-alarm.css';
import { relativeRange, type GraphTimeRange } from '../../time-range/graph-time-range';

const PREVIEW_RANGE = relativeRange('3h');
const PREVIEW_HEIGHT = 220;
const THRESHOLD_TYPE_COLUMNS = 2;
/** The console shows three data source tiles and two type tiles; Playground keeps their widths. */
const DATA_SOURCE_COLUMNS = 3;
const TYPE_COLUMNS = 2;

interface MetricStepProps {
  values: AlarmWizardValues;
  errors: MetricStepErrors;
  /** An alarm keeps its data source. */
  isEdit: boolean;
  onChange: (changes: Partial<AlarmWizardValues>) => void;
}

/**
 * Step 1 of Create alarm: data source, metric and conditions (captures 03 and 11), or the
 * scheduled query of a log alarm.
 */
export function MetricStep({ values, errors, isEdit, onChange }: MetricStepProps) {
  const [isSelectingMetric, setIsSelectingMetric] = useState(false);
  const graphedMetric = toGraphedMetric(values);

  /** Log alarms take fewer kinds of actions, so the others are dropped. */
  function changeDataSource(dataSource: AlarmDataSource): void {
    onChange({
      dataSource,
      actions:
        dataSource === 'logs'
          ? values.actions.filter((action) => LOG_ALARM_ACTION_KINDS.includes(action.kind))
          : values.actions,
    });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" description="Select the type of data to monitor">
            Data source
          </Header>
        }
      >
        <Tiles
          value={values.dataSource}
          ariaLabel="Data source"
          columns={DATA_SOURCE_COLUMNS}
          items={[
            {
              value: 'metrics',
              label: 'Metrics',
              description: 'Monitor CloudWatch metrics',
              disabled: isEdit,
            },
            {
              value: 'logs',
              label: 'Logs',
              description: 'Monitor CloudWatch log queries',
              disabled: isEdit,
            },
          ]}
          onChange={({ detail }) => changeDataSource(detail.value as AlarmDataSource)}
        />
      </Container>
      {values.dataSource === 'logs' ? (
        <LogQueryStep values={values} errors={errors} onChange={onChange} />
      ) : (
        <MetricFields
          values={values}
          errors={errors}
          onChange={onChange}
          onSelectMetric={() => setIsSelectingMetric(true)}
        />
      )}
      {isSelectingMetric && (
        <SelectMetricModal
          initialMetric={graphedMetric}
          onDismiss={() => setIsSelectingMetric(false)}
          onSelect={(metric) => {
            const { stat, period, ...summary } = metric;
            onChange({ metric: summary, statistic: stat, period });
            setIsSelectingMetric(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}

/** The Type, Metric and Conditions containers of a metric alarm. */
function MetricFields({
  values,
  errors,
  onChange,
  onSelectMetric,
}: Omit<MetricStepProps, 'isEdit'> & { onSelectMetric: () => void }) {
  const [previewRange, setPreviewRange] = useState<GraphTimeRange>(PREVIEW_RANGE);
  const graphedMetric = toGraphedMetric(values);
  const threshold = parseThreshold(values.thresholdText);
  const metricName = values.metric?.metricName ?? 'the metric';
  const isAnomaly = isAnomalyThreshold(values);
  const datapoints = Number(values.datapointsToAlarmText) || 1;
  const periods = Number(values.evaluationPeriodsText) || 1;

  const metricContainer = values.metric ? (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button ariaLabel="Edit metric" onClick={onSelectMetric}>
              Edit
            </Button>
          }
        >
          Metric
        </Header>
      }
    >
      <Grid
        gridDefinition={[{ colspan: { default: 12, xs: 8 } }, { colspan: { default: 12, xs: 4 } }]}
      >
        <MetricGraphPanel
          metrics={graphedMetric ? [graphedMetric] : []}
          range={previewRange}
          onRangeChange={setPreviewRange}
          title="Preview"
          headerVariant="h3"
          description={
            isAnomaly
              ? describeAnomalyTrigger(values.anomalyOperator, datapoints, values.period, periods)
              : describeAlarmTrigger(values.comparisonOperator, datapoints, values.period, periods)
          }
          ariaLabel="Alarm metric preview chart"
          thresholds={
            threshold === null || isAnomaly
              ? []
              : [{ label: `Threshold ${threshold}`, value: threshold }]
          }
          height={PREVIEW_HEIGHT}
        />
        <SpaceBetween size="m">
          <FormField label="Namespace">
            <Box>{values.metric.namespace}</Box>
          </FormField>
          <FormField label="Metric name">
            <Box>{values.metric.metricName}</Box>
          </FormField>
          {values.metric.dimensions.map((dimension) => (
            <FormField key={dimension.name} label={dimension.name}>
              <Box>{dimension.value}</Box>
            </FormField>
          ))}
          <FormField label="Statistic" errorText={errors.statistic}>
            <Autosuggest
              value={values.statistic}
              options={STATISTIC_NAMES.map((name) => ({ value: name }))}
              ariaLabel="Statistic"
              enteredTextLabel={(value) => `Use: "${value}"`}
              onChange={({ detail }) => onChange({ statistic: detail.value })}
            />
          </FormField>
          <FormField label="Period">
            <Select
              selectedOption={periodOption(values.period)}
              options={periodOptions(ALARM_PERIODS)}
              ariaLabel="Period"
              onChange={({ detail }) => onChange({ period: Number(detail.selectedOption.value) })}
            />
          </FormField>
        </SpaceBetween>
      </Grid>
    </Container>
  ) : (
    <Container header={<Header variant="h2">Metric</Header>}>
      <FormField errorText={errors.metric}>
        <Button variant="primary" onClick={onSelectMetric}>
          Select metric
        </Button>
      </FormField>
    </Container>
  );

  return (
    <>
      <Container
        header={
          <Header variant="h2" description="Choose the metric type for this alarm.">
            Type
          </Header>
        }
      >
        <Tiles
          value="classic"
          ariaLabel="Type"
          columns={TYPE_COLUMNS}
          items={[
            {
              value: 'classic',
              label: 'Classic',
              description: 'Use the standard CloudWatch metric selection experience.',
            },
          ]}
        />
      </Container>
      {metricContainer}
      {/* As in the console, the conditions appear once a metric is selected */}
      {values.metric && (
        <Container header={<Header variant="h2">Conditions</Header>}>
          <SpaceBetween size="l">
            <FormField label="Threshold type">
              <Tiles
                value={values.thresholdType}
                ariaLabel="Threshold type"
                columns={THRESHOLD_TYPE_COLUMNS}
                items={[
                  { value: 'static', label: 'Static', description: 'Use a value as a threshold' },
                  {
                    value: 'anomaly',
                    label: 'Anomaly detection',
                    description: 'Use a band as a threshold',
                  },
                ]}
                onChange={({ detail }) =>
                  onChange({ thresholdType: detail.value as ThresholdType })
                }
              />
            </FormField>
            {isAnomaly ? (
              <AnomalyThresholdFields
                subject={metricName}
                values={values}
                errors={errors}
                onChange={onChange}
              />
            ) : (
              <StaticThresholdFields
                subject={metricName}
                values={values}
                errors={errors}
                onChange={onChange}
              />
            )}
            <EvaluationFields values={values} errors={errors} onChange={onChange} />
          </SpaceBetween>
        </Container>
      )}
    </>
  );
}
