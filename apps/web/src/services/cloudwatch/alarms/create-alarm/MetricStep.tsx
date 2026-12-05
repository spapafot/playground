import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import type { MetricTimeRangeId } from '../../../../components/metric-time-range';
import { MetricGraphPanel } from '../../metrics/MetricGraphPanel';
import {
  ALARM_PERIODS,
  STATISTIC_NAMES,
  periodOption,
  periodOptions,
} from '../../metrics/metrics-format';
import {
  COMPARISON_OPERATORS,
  TREAT_MISSING_DATA_OPTIONS,
  describeAlarmTrigger,
} from '../alarm-format';
import type { ComparisonOperator, TreatMissingData } from '../alarms-types';
import {
  parseThreshold,
  toGraphedMetric,
  type AlarmWizardValues,
  type MetricStepErrors,
} from './create-alarm-model';
import { SelectMetricModal } from './SelectMetricModal';

import './create-alarm.css';

const PREVIEW_RANGE: MetricTimeRangeId = '3h';
const PREVIEW_HEIGHT = 220;
const THRESHOLD_PLACEHOLDER = '10000';
/** The console shows three data source tiles and two type tiles; Playground keeps their widths. */
const DATA_SOURCE_COLUMNS = 3;
const TYPE_COLUMNS = 2;

interface MetricStepProps {
  values: AlarmWizardValues;
  errors: MetricStepErrors;
  onChange: (changes: Partial<AlarmWizardValues>) => void;
}

/** Step 1 of Create alarm: data source, metric and conditions (captures 03 and 11). */
export function MetricStep({ values, errors, onChange }: MetricStepProps) {
  const [isSelectingMetric, setIsSelectingMetric] = useState(false);
  const [previewRange, setPreviewRange] = useState<MetricTimeRangeId>(PREVIEW_RANGE);
  const graphedMetric = toGraphedMetric(values);
  const threshold = parseThreshold(values.thresholdText);
  const metricName = values.metric?.metricName ?? 'the metric';

  const metricContainer = values.metric ? (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button ariaLabel="Edit metric" onClick={() => setIsSelectingMetric(true)}>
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
          description={describeAlarmTrigger(
            values.comparisonOperator,
            Number(values.datapointsToAlarmText) || 1,
            values.period,
            Number(values.evaluationPeriodsText) || 1,
          )}
          ariaLabel="Alarm metric preview chart"
          thresholds={
            threshold === null ? [] : [{ label: `Threshold ${threshold}`, value: threshold }]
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
        <Button variant="primary" onClick={() => setIsSelectingMetric(true)}>
          Select metric
        </Button>
      </FormField>
    </Container>
  );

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
          value="metrics"
          ariaLabel="Data source"
          columns={DATA_SOURCE_COLUMNS}
          items={[
            { value: 'metrics', label: 'Metrics', description: 'Monitor CloudWatch metrics' },
          ]}
        />
      </Container>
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
                value="static"
                ariaLabel="Threshold type"
                items={[
                  { value: 'static', label: 'Static', description: 'Use a value as a threshold' },
                ]}
              />
            </FormField>
            <FormField
              label={`Whenever ${metricName} is...`}
              description="Define the alarm condition."
            >
              <Tiles
                value={values.comparisonOperator}
                ariaLabel="Alarm condition"
                columns={4}
                items={COMPARISON_OPERATORS.map((operator) => ({
                  value: operator.value,
                  label: operator.label,
                  description: `${operator.symbol} threshold`,
                }))}
                onChange={({ detail }) =>
                  onChange({ comparisonOperator: detail.value as ComparisonOperator })
                }
              />
            </FormField>
            <FormField
              label="than..."
              description="Define the threshold value."
              constraintText="Must be a number."
              errorText={errors.threshold}
            >
              <div className="lc-cw-threshold-input">
                <Input
                  value={values.thresholdText}
                  placeholder={THRESHOLD_PLACEHOLDER}
                  inputMode="decimal"
                  ariaLabel="Threshold value"
                  onChange={({ detail }) => onChange({ thresholdText: detail.value })}
                />
              </div>
            </FormField>
            <ExpandableSection headerText="Additional configuration" defaultExpanded>
              <SpaceBetween size="l">
                <FormField
                  label="Datapoints to alarm"
                  description="Define the number of datapoints within the evaluation period that must be breaching to cause the alarm to go to ALARM state."
                  errorText={errors.datapoints}
                >
                  <div className="lc-cw-datapoints">
                    <Input
                      value={values.datapointsToAlarmText}
                      inputMode="numeric"
                      ariaLabel="Datapoints to alarm"
                      onChange={({ detail }) => onChange({ datapointsToAlarmText: detail.value })}
                    />
                    <span>out of</span>
                    <Input
                      value={values.evaluationPeriodsText}
                      inputMode="numeric"
                      ariaLabel="Evaluation periods"
                      onChange={({ detail }) => onChange({ evaluationPeriodsText: detail.value })}
                    />
                  </div>
                </FormField>
                <FormField
                  label="Missing data treatment"
                  description="How to treat missing data when evaluating the alarm."
                >
                  <Select
                    selectedOption={
                      TREAT_MISSING_DATA_OPTIONS.find(
                        (option) => option.value === values.treatMissingData,
                      ) ?? null
                    }
                    options={TREAT_MISSING_DATA_OPTIONS.map((option) => ({ ...option }))}
                    ariaLabel="Missing data treatment"
                    onChange={({ detail }) =>
                      onChange({
                        treatMissingData: detail.selectedOption.value as TreatMissingData,
                      })
                    }
                  />
                </FormField>
              </SpaceBetween>
            </ExpandableSection>
          </SpaceBetween>
        </Container>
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
