import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { formatPeriod } from '../../metrics/metrics-format';
import { ALARM_STATE_DISPLAY, comparisonSymbol, treatMissingDataLabel } from '../alarm-format';
import { useSnsTopics } from '../alarms-queries';
import { STEP_INDEX, STEP_TITLES, type AlarmWizardValues } from './create-alarm-model';

interface ReviewStepProps {
  values: AlarmWizardValues;
  onEdit: (stepIndex: number) => void;
}

function StepHeader({ stepIndex, onEdit }: { stepIndex: number; onEdit: (index: number) => void }) {
  return (
    <Header variant="h2" actions={<Button onClick={() => onEdit(stepIndex)}>Edit</Button>}>
      {`Step ${stepIndex + 1}: ${STEP_TITLES[stepIndex] ?? ''}`}
    </Header>
  );
}

/** Step 4 of Create alarm (built without a capture): every setting, with an Edit per step. */
export function ReviewStep({ values, onEdit }: ReviewStepProps) {
  const topicNames = new Map((useSnsTopics().data ?? []).map((topic) => [topic.arn, topic.name]));
  const metric = values.metric;
  const dimensions = metric?.dimensions ?? [];

  return (
    <SpaceBetween size="l">
      <Container header={<StepHeader stepIndex={STEP_INDEX.metric} onEdit={onEdit} />}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Namespace', value: metric?.namespace ?? '-' },
            { label: 'Metric name', value: metric?.metricName ?? '-' },
            ...dimensions.map((dimension) => ({ label: dimension.name, value: dimension.value })),
            { label: 'Statistic', value: values.statistic },
            { label: 'Period', value: formatPeriod(values.period) },
            { label: 'Threshold type', value: 'Static' },
            {
              label: 'Conditions',
              value: `${metric?.metricName ?? '-'} ${comparisonSymbol(values.comparisonOperator)} ${values.thresholdText}`,
            },
            {
              label: 'Datapoints to alarm',
              value: `${values.datapointsToAlarmText} out of ${values.evaluationPeriodsText}`,
            },
            {
              label: 'Missing data treatment',
              value: treatMissingDataLabel(values.treatMissingData),
            },
          ]}
        />
      </Container>
      <Container header={<StepHeader stepIndex={STEP_INDEX.actions} onEdit={onEdit} />}>
        {values.notifications.length === 0 ? (
          <Box color="text-body-secondary">No actions</Box>
        ) : (
          <KeyValuePairs
            columns={2}
            items={values.notifications.map((notification) => ({
              label: `When ${ALARM_STATE_DISPLAY[notification.state].triggerLabel}`,
              value: `Send a notification to ${topicNames.get(notification.topicArn ?? '') ?? notification.topicArn ?? '-'}`,
            }))}
          />
        )}
      </Container>
      <Container header={<StepHeader stepIndex={STEP_INDEX.details} onEdit={onEdit} />}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Alarm name', value: values.name.trim() || '-' },
            { label: 'Alarm description', value: values.description.trim() || '-' },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
