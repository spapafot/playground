import Alert from '@cloudscape-design/components/alert';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import type { Ec2ActionType } from '../../../cloudwatch/alarms/actions/alarm-actions-model';
import { COMPARISON_OPERATORS } from '../../../cloudwatch/alarms/alarm-format';
import { useSnsTopics } from '../../../cloudwatch/alarms/alarms-queries';
import type { ComparisonOperator } from '../../../cloudwatch/alarms/alarms-types';
import {
  GRAPH_PERIODS,
  periodOption,
  periodOptions,
} from '../../../cloudwatch/metrics/metrics-format';
import { lookupStatusProps } from '../../components/network-select-status';
import {
  defaultThreshold,
  INSTANCE_METRIC_OPTIONS,
  metricUnit,
  NEW_TOPIC,
  SAMPLE_STATISTICS,
  type InstanceAlarmErrors,
  type InstanceAlarmValues,
} from './instance-alarm-model';

interface SectionProps {
  values: InstanceAlarmValues;
  errors: InstanceAlarmErrors;
  onChange: (changes: Partial<InstanceAlarmValues>) => void;
}

const ACTION_OPTIONS: Array<SelectProps.Option & { value: Ec2ActionType }> = [
  { value: 'recover', label: 'Recover' },
  { value: 'stop', label: 'Stop' },
  { value: 'terminate', label: 'Terminate' },
  { value: 'reboot', label: 'Reboot' },
];
const ACTION_EFFECTS: Readonly<Record<Ec2ActionType, string>> = {
  recover: 'The emulator records a recovery of the instance. The instance keeps running.',
  stop: 'The emulator really stops the instance when the alarm goes into the In alarm state.',
  terminate:
    "The emulator really terminates the instance when the alarm goes into the In alarm state. A terminated instance can't be started again.",
  reboot: 'The emulator reboots the instance when the alarm goes into the In alarm state.',
};
const NEW_TOPIC_OPTION: SelectProps.Option = { value: NEW_TOPIC, label: 'Create a new topic' };
const STATISTIC_OPTIONS: SelectProps.Option[] = SAMPLE_STATISTICS.map((option) => ({ ...option }));
const METRIC_OPTIONS: SelectProps.Option[] = INSTANCE_METRIC_OPTIONS.map(({ value, label }) => ({
  value,
  label,
}));
const OPERATOR_OPTIONS: SelectProps.Option[] = COMPARISON_OPERATORS.map(({ value, symbol }) => ({
  value,
  label: symbol,
}));
const PERIOD_OPTIONS = periodOptions(GRAPH_PERIODS);

function optionOf(options: readonly SelectProps.Option[], value: string): SelectProps.Option {
  return options.find((option) => option.value === value) ?? { value, label: value };
}

export function NotificationSection({ values, errors, onChange }: SectionProps) {
  const topics = useSnsTopics();
  const options: SelectProps.Option[] = [
    NEW_TOPIC_OPTION,
    ...(topics.data ?? []).map((topic) => ({ value: topic.arn, label: topic.name })),
  ];
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Send a notification to an Amazon SNS topic when the alarm is triggered."
          actions={
            <Toggle
              ariaLabel="Alarm notification"
              checked={values.notifies}
              onChange={({ detail }) => onChange({ notifies: detail.checked })}
            />
          }
        >
          Alarm notification
        </Header>
      }
    >
      {values.notifies ? (
        <SpaceBetween size="l">
          <FormField label="SNS topic" errorText={errors.topic}>
            <Select
              selectedOption={values.topicArn ? optionOf(options, values.topicArn) : null}
              options={options}
              placeholder="Select an SNS topic"
              filteringType="auto"
              {...lookupStatusProps(topics, 'Loading topics')}
              onChange={({ detail }) => onChange({ topicArn: detail.selectedOption.value ?? '' })}
            />
          </FormField>
          {values.topicArn === NEW_TOPIC && (
            <FormField
              label="Topic name"
              description="The topic is created with the alarm. Add its subscriptions in Amazon SNS."
              errorText={errors.newTopicName}
            >
              <Input
                value={values.newTopicName}
                onChange={({ detail }) => onChange({ newTopicName: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      ) : (
        'The alarm sends no notification.'
      )}
    </Container>
  );
}

export function ActionSection({ values, errors, onChange }: SectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Specify the action to take when the alarm is triggered."
          actions={
            <Toggle
              ariaLabel="Alarm action"
              checked={values.runsAction}
              onChange={({ detail }) => onChange({ runsAction: detail.checked })}
            />
          }
        >
          Alarm action
        </Header>
      }
    >
      <SpaceBetween size="l">
        {values.runsAction ? (
          <FormField label="Action">
            <Select
              selectedOption={optionOf(ACTION_OPTIONS, values.action)}
              options={ACTION_OPTIONS}
              onChange={({ detail }) =>
                onChange({ action: detail.selectedOption.value as Ec2ActionType })
              }
            />
          </FormField>
        ) : (
          <div>The alarm takes no action on the instance.</div>
        )}
        {values.runsAction && (
          <Alert type={values.action === 'recover' ? 'info' : 'warning'}>
            {ACTION_EFFECTS[values.action]}
          </Alert>
        )}
        {errors.action && <Alert type="error">{errors.action}</Alert>}
      </SpaceBetween>
    </Container>
  );
}

interface ThresholdSectionProps extends SectionProps {
  /** The name field's text; a saved alarm keeps its name. */
  name: string;
  isNew: boolean;
}

export function ThresholdSection({ values, errors, onChange, name, isNew }: ThresholdSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description="Specify the metric thresholds for the alarm.">
          Alarm thresholds
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={2}>
          <FormField label="Group samples by">
            <Select
              selectedOption={optionOf(STATISTIC_OPTIONS, values.statistic)}
              options={STATISTIC_OPTIONS}
              onChange={({ detail }) => onChange({ statistic: detail.selectedOption.value ?? '' })}
            />
          </FormField>
          <FormField label="Type of data to sample">
            <Select
              selectedOption={optionOf(METRIC_OPTIONS, values.metricName)}
              options={METRIC_OPTIONS}
              filteringType="auto"
              onChange={({ detail }) => {
                const metricName = detail.selectedOption.value ?? '';
                // A threshold in percent says nothing about bytes, so it goes with the metric
                onChange({ metricName, thresholdText: defaultThreshold(metricName) });
              }}
            />
          </FormField>
          <FormField label="Alarm when">
            <Select
              selectedOption={optionOf(OPERATOR_OPTIONS, values.comparisonOperator)}
              options={OPERATOR_OPTIONS}
              onChange={({ detail }) =>
                onChange({ comparisonOperator: detail.selectedOption.value as ComparisonOperator })
              }
            />
          </FormField>
          <FormField label={metricUnit(values.metricName)} errorText={errors.threshold}>
            <Input
              value={values.thresholdText}
              inputMode="decimal"
              onChange={({ detail }) => onChange({ thresholdText: detail.value })}
            />
          </FormField>
          <FormField label="Consecutive period" errorText={errors.periods}>
            <Input
              value={values.periodsText}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ periodsText: detail.value })}
            />
          </FormField>
          <FormField label="Period">
            <Select
              selectedOption={periodOption(values.period)}
              options={PERIOD_OPTIONS}
              onChange={({ detail }) => onChange({ period: Number(detail.selectedOption.value) })}
            />
          </FormField>
        </ColumnLayout>
        <FormField
          label="Alarm name"
          constraintText={
            isNew ? 'You cannot edit the name after you create the alarm.' : undefined
          }
          errorText={errors.name}
          stretch
        >
          <Input
            value={name}
            readOnly={!isNew}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
