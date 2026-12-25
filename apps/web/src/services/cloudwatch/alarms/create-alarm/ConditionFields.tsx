import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useId } from 'react';

import {
  ANOMALY_COMPARISON_OPERATORS,
  COMPARISON_OPERATORS,
  TREAT_MISSING_DATA_OPTIONS,
} from '../alarm-format';
import type {
  AnomalyComparisonOperator,
  ComparisonOperator,
  TreatMissingData,
} from '../alarms-types';
import type { AlarmWizardValues, MetricStepErrors } from './create-alarm-model';

import './create-alarm.css';

const THRESHOLD_PLACEHOLDER = '10000';
const OPERATOR_COLUMNS = 4;

interface ConditionFieldsProps {
  values: AlarmWizardValues;
  errors: MetricStepErrors;
  onChange: (changes: Partial<AlarmWizardValues>) => void;
}

/** "Whenever <subject> is..." Greater, Greater/Equal, Lower/Equal or Lower "than..." a value. */
export function StaticThresholdFields({
  subject,
  values,
  errors,
  onChange,
}: ConditionFieldsProps & { subject: string }) {
  // Its own SpaceBetween: inside the caller's, a fragment would be one child without gaps
  return (
    <SpaceBetween size="l">
      <FormField label={`Whenever ${subject} is...`} description="Define the alarm condition.">
        <Tiles
          value={values.comparisonOperator}
          ariaLabel="Alarm condition"
          columns={OPERATOR_COLUMNS}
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
    </SpaceBetween>
  );
}

const ANOMALY_OPERATOR_COLUMNS = 3;

/** "Whenever <metric> is..." outside of, greater or lower than the band, and the band width. */
export function AnomalyThresholdFields({
  subject,
  values,
  errors,
  onChange,
}: ConditionFieldsProps & { subject: string }) {
  // Its own SpaceBetween: inside the caller's, a fragment would be one child without gaps
  return (
    <SpaceBetween size="l">
      <FormField label={`Whenever ${subject} is...`} description="Define the alarm condition.">
        <Tiles
          value={values.anomalyOperator}
          ariaLabel="Alarm condition"
          columns={ANOMALY_OPERATOR_COLUMNS}
          items={ANOMALY_COMPARISON_OPERATORS.map((operator) => ({ ...operator }))}
          onChange={({ detail }) =>
            onChange({ anomalyOperator: detail.value as AnomalyComparisonOperator })
          }
        />
      </FormField>
      <FormField
        label="Anomaly detection threshold"
        description="Based on a standard deviation. Higher number means thicker band, lower number means thinner band."
        constraintText="Must be a number greater than 0."
        errorText={errors.bandWidth}
      >
        <div className="lc-cw-threshold-input">
          <Input
            value={values.bandWidthText}
            inputMode="decimal"
            ariaLabel="Anomaly detection threshold"
            onChange={({ detail }) => onChange({ bandWidthText: detail.value })}
          />
        </div>
      </FormField>
    </SpaceBetween>
  );
}

interface EvaluationLabels {
  label: string;
  description: string;
  alarmAriaLabel: string;
  evaluateAriaLabel: string;
}

const DATAPOINT_LABELS: EvaluationLabels = {
  label: 'Datapoints to alarm',
  description:
    'Define the number of datapoints within the evaluation period that must be breaching to cause the alarm to go to ALARM state.',
  alarmAriaLabel: 'Datapoints to alarm',
  evaluateAriaLabel: 'Evaluation periods',
};

export const QUERY_RESULT_LABELS: EvaluationLabels = {
  label: 'Query results to alarm',
  description:
    'Define the number of the most recent query results that must breach the threshold to cause the alarm to go to ALARM state. Up to 100 results.',
  alarmAriaLabel: 'Query results to alarm',
  evaluateAriaLabel: 'Query results to evaluate',
};

/** "Additional configuration": M out of N and the missing data treatment. */
export function EvaluationFields({
  values,
  errors,
  onChange,
  labels = DATAPOINT_LABELS,
}: ConditionFieldsProps & { labels?: EvaluationLabels }) {
  // A FormField gives its ID to every control in it
  const evaluationPeriodsId = useId();
  return (
    <ExpandableSection headerText="Additional configuration" defaultExpanded>
      <SpaceBetween size="l">
        <FormField
          label={labels.label}
          description={labels.description}
          errorText={errors.datapoints}
        >
          <div className="lc-cw-datapoints">
            <Input
              value={values.datapointsToAlarmText}
              inputMode="numeric"
              ariaLabel={labels.alarmAriaLabel}
              ariaLabelledby=""
              onChange={({ detail }) => onChange({ datapointsToAlarmText: detail.value })}
            />
            <span>out of</span>
            <Input
              controlId={evaluationPeriodsId}
              value={values.evaluationPeriodsText}
              inputMode="numeric"
              ariaLabel={labels.evaluateAriaLabel}
              ariaLabelledby=""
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
              onChange({ treatMissingData: detail.selectedOption.value as TreatMissingData })
            }
          />
        </FormField>
      </SpaceBetween>
    </ExpandableSection>
  );
}
