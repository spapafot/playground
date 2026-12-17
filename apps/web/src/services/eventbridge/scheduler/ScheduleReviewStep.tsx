import Container from '@cloudscape-design/components/container';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { DateTimeValue } from '../../../components/date-time-value';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { EMPTY_VALUE } from '../../../config';
import { ReviewStepHeader } from '../components/ReviewStepHeader';
import { RuleStatus } from '../components/RuleStatus';
import { resourceNameFromArn, TARGET_KIND_LABELS } from '../eventbridge-format';
import { buildDeliverySettings, formatEventAge } from '../targets/delivery-settings';
import {
  buildScheduleExpression,
  FLEXIBLE_WINDOW_OFF,
  SCHEDULE_STEP,
  type ScheduleFormValues,
} from './schedule-form-model';
import { scheduleTargetArn } from './schedule-target-model';

const REVIEW_COLUMNS = 3;

function formatTyped({ date, time }: DateTimeValue): string {
  return `${date} ${time}`.trim() || EMPTY_VALUE;
}

function formatRole(role: ServiceRoleChoice): string {
  return role.mode === 'new'
    ? `${role.roleName} (new)`
    : resourceNameFromArn(role.roleArn ?? '') || EMPTY_VALUE;
}

interface ScheduleReviewStepProps {
  values: ScheduleFormValues;
  stepTitles: string[];
  onEdit: (stepIndex: number) => void;
}

export function ScheduleReviewStep({ values, stepTitles, onEdit }: ScheduleReviewStepProps) {
  const headerProps = { stepTitles, onEdit };
  const { target } = values;
  const delivery = buildDeliverySettings(values.delivery);

  return (
    <SpaceBetween size="l">
      <Container header={<ReviewStepHeader stepIndex={SCHEDULE_STEP.pattern} {...headerProps} />}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            { label: 'Schedule name', value: values.name.trim() },
            { label: 'Description', value: values.description.trim() || EMPTY_VALUE },
            { label: 'Schedule group', value: values.groupName },
            { label: 'Schedule expression', value: buildScheduleExpression(values) },
            { label: 'Time zone', value: values.timeZone },
            {
              label: 'Flexible time window',
              value:
                values.flexibleWindow === FLEXIBLE_WINDOW_OFF
                  ? 'Off'
                  : `${values.flexibleWindow} minutes`,
            },
            { label: 'Start date and time', value: formatTyped(values.startAt) },
            { label: 'End date and time', value: formatTyped(values.endAt) },
          ]}
        />
      </Container>
      <Container header={<ReviewStepHeader stepIndex={SCHEDULE_STEP.target} {...headerProps} />}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            {
              label: 'Target type',
              value: target.kind ? TARGET_KIND_LABELS[target.kind] : EMPTY_VALUE,
            },
            { label: 'Target ARN', value: scheduleTargetArn(target) },
            { label: 'Input', value: target.input.trim() || EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container header={<ReviewStepHeader stepIndex={SCHEDULE_STEP.settings} {...headerProps} />}>
        <KeyValuePairs
          columns={REVIEW_COLUMNS}
          items={[
            {
              label: 'Schedule state',
              value: <RuleStatus state={values.enabled ? 'ENABLED' : 'DISABLED'} />,
            },
            {
              label: 'Action after completion',
              value: values.deletesAfterCompletion ? 'Delete' : 'None',
            },
            {
              label: 'Maximum age of event',
              value: formatEventAge(delivery.maximumEventAgeInSeconds),
            },
            { label: 'Retry attempts', value: delivery.maximumRetryAttempts },
            { label: 'Dead-letter queue', value: delivery.deadLetterQueueArn ?? EMPTY_VALUE },
            { label: 'AWS KMS key', value: values.kmsKeyArn.trim() || 'AWS owned key' },
            { label: 'Execution role', value: formatRole(values.role) },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
