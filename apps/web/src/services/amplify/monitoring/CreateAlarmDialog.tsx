import { Alert, Button, SelectField, Text, TextField } from '@aws-amplify/ui-react';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { AmplifyDialog, Icon, SelectableCard, SelectableCardGroup, useAmplifyToast } from '../ui';
import {
  ALARM_METRIC_LABELS,
  ALARM_OPERATOR_OPTIONS,
  ALARM_PERIOD_LABELS,
  alarmStatistic,
} from './alarm-format';
import { useAlarmTopics, useCreateAlarm } from './monitoring-queries';
import {
  ALARM_METRICS,
  ALARM_OPERATORS,
  ALARM_PERIODS,
  type AlarmMetricName,
  type AlarmOperator,
  type AlarmPeriod,
  type CreateAlarmInput,
} from './monitoring-types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAILS = 20;
const MAX_NAME_LENGTH = 255;
/** CloudWatch evaluates at most 7 days of data for an alarm. */
const MAX_EVALUATION_SECONDS = 7 * 24 * 3600;
const REQUIRED = 'Required';
/** The Create alarm dialog is 600 px wide in capture 30. */
const DIALOG_WIDTH = 600;

interface AlarmDraft {
  metricName: AlarmMetricName;
  alarmName: string;
  notificationType: 'NEW' | 'EXISTING';
  emails: string[];
  topicArn: string;
  operator: AlarmOperator;
  threshold: string;
  evaluationPeriods: string;
  period: AlarmPeriod;
}

interface AlarmErrors {
  alarmName?: string;
  emails: (string | undefined)[];
  emailList?: string;
  topicArn?: string;
  threshold?: string;
  evaluationPeriods?: string;
}

const INITIAL_DRAFT: AlarmDraft = {
  metricName: 'Requests',
  alarmName: '',
  notificationType: 'NEW',
  emails: [''],
  topicArn: '',
  operator: 'GreaterThanOrEqualToThreshold',
  threshold: '1',
  evaluationPeriods: '1',
  period: 60,
};

function draftErrors(draft: AlarmDraft): AlarmErrors {
  const errors: AlarmErrors = { emails: [] };
  const name = draft.alarmName.trim();
  if (name === '') {
    errors.alarmName = REQUIRED;
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.alarmName = `Enter at most ${MAX_NAME_LENGTH} characters.`;
  }
  if (draft.notificationType === 'NEW') {
    if (draft.emails.length === 0) {
      errors.emailList = 'Add at least one email address.';
    }
    errors.emails = draft.emails.map((email) => {
      if (email.trim() === '') {
        return REQUIRED;
      }
      return EMAIL_PATTERN.test(email.trim()) ? undefined : 'Enter a valid email address.';
    });
  } else if (draft.topicArn === '') {
    errors.topicArn = 'Choose an SNS topic.';
  }
  if (draft.threshold.trim() === '' || !Number.isFinite(Number(draft.threshold))) {
    errors.threshold = 'Enter a number.';
  }
  const periods = Number(draft.evaluationPeriods);
  if (!Number.isInteger(periods) || periods < 1) {
    errors.evaluationPeriods = 'Enter a whole number of 1 or more.';
  } else if (periods * draft.period > MAX_EVALUATION_SECONDS) {
    errors.evaluationPeriods = 'The periods can cover at most 7 days.';
  }
  return errors;
}

function hasErrors(errors: AlarmErrors): boolean {
  return (
    errors.alarmName !== undefined ||
    errors.emailList !== undefined ||
    errors.topicArn !== undefined ||
    errors.threshold !== undefined ||
    errors.evaluationPeriods !== undefined ||
    errors.emails.some((error) => error !== undefined)
  );
}

function toInput(draft: AlarmDraft): CreateAlarmInput {
  return {
    alarmName: draft.alarmName.trim(),
    metricName: draft.metricName,
    comparisonOperator: draft.operator,
    threshold: Number(draft.threshold),
    evaluationPeriods: Number(draft.evaluationPeriods),
    period: draft.period,
    notification:
      draft.notificationType === 'NEW'
        ? { type: 'NEW', emails: draft.emails.map((email) => email.trim()) }
        : { type: 'EXISTING', topicArn: draft.topicArn },
  };
}

interface CreateAlarmDialogProps {
  appId: string;
  onClose: () => void;
}

/** Create alarm (capture 30): a metric, a name, the SNS notification and the condition. */
export function CreateAlarmDialog({ appId, onClose }: CreateAlarmDialogProps) {
  const toast = useAmplifyToast();
  const create = useCreateAlarm(appId);
  const [draft, setDraft] = useState<AlarmDraft>(INITIAL_DRAFT);
  const [showErrors, setShowErrors] = useState(false);
  const topics = useAlarmTopics(appId, draft.notificationType === 'EXISTING');
  const errors = showErrors ? draftErrors(draft) : { emails: [] };

  function change(next: Partial<AlarmDraft>): void {
    setDraft((current) => ({ ...current, ...next }));
  }

  function confirm(): void {
    setShowErrors(true);
    if (hasErrors(draftErrors(draft))) {
      return;
    }
    create.mutate(toInput(draft), {
      onSuccess: (alarm) => {
        toast.show({ type: 'success', message: `Successfully created ${alarm.alarmName}.` });
        onClose();
      },
    });
  }

  const metricLabel = ALARM_METRIC_LABELS[draft.metricName];

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Create alarm"
      maxWidth={DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <DoubleClickGuard>
            <Button variation="primary" isLoading={create.isPending} onClick={confirm}>
              Confirm
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <SelectField
          label="Metric"
          value={draft.metricName}
          onChange={(event) => change({ metricName: event.target.value as AlarmMetricName })}
        >
          {ALARM_METRICS.map((metric) => (
            <option key={metric} value={metric}>
              {ALARM_METRIC_LABELS[metric]}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Name of alarm"
          data-autofocus
          value={draft.alarmName}
          hasError={errors.alarmName !== undefined}
          errorMessage={errors.alarmName}
          onChange={(event) => change({ alarmName: event.target.value })}
        />
        <div className="pg-amh-stack pg-amh-stack--small">
          <Text>Set up notifications</Text>
          <SelectableCardGroup legend="Set up notifications" columns={2}>
            <SelectableCard
              name="alarmNotification"
              value="NEW"
              label="New"
              description="We will create a new SNS topic for you with an email address"
              checked={draft.notificationType === 'NEW'}
              onChange={() => change({ notificationType: 'NEW' })}
            />
            <SelectableCard
              name="alarmNotification"
              value="EXISTING"
              label="Existing"
              description="Select an SNS Topic of recipient(s)"
              checked={draft.notificationType === 'EXISTING'}
              onChange={() => change({ notificationType: 'EXISTING' })}
            />
          </SelectableCardGroup>
        </div>
        {draft.notificationType === 'NEW' ? (
          <EmailRows
            emails={draft.emails}
            errors={errors.emails}
            listError={errors.emailList}
            onChange={(emails) => change({ emails })}
          />
        ) : (
          <SelectField
            label="SNS topic"
            placeholder={topics.isPending ? 'Loading topics' : 'Choose a topic'}
            value={draft.topicArn}
            hasError={errors.topicArn !== undefined || topics.isError}
            errorMessage={errors.topicArn ?? topics.error?.message}
            onChange={(event) => change({ topicArn: event.target.value })}
          >
            {(topics.data ?? []).map((topic) => (
              <option key={topic.topicArn} value={topic.topicArn}>
                {topic.name}
              </option>
            ))}
          </SelectField>
        )}
        <fieldset className="pg-amh-fieldset pg-amh-stack pg-amh-stack--small">
          <legend>
            <Text>
              Whenever the {alarmStatistic(draft.metricName)} of {metricLabel}...
            </Text>
          </legend>
          <div className="pg-amh-sentence">
            <SelectField
              label="Operator"
              labelHidden
              size="small"
              className="pg-amh-medium"
              value={draft.operator}
              onChange={(event) => change({ operator: event.target.value as AlarmOperator })}
            >
              {ALARM_OPERATORS.map((operator) => (
                <option key={operator} value={operator}>
                  {ALARM_OPERATOR_OPTIONS[operator]}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Threshold"
              labelHidden
              size="small"
              type="number"
              className="pg-amh-narrow"
              value={draft.threshold}
              hasError={errors.threshold !== undefined}
              onChange={(event) => change({ threshold: event.target.value })}
            />
            <Text>for at least</Text>
          </div>
          <div className="pg-amh-sentence">
            <TextField
              label="Evaluation periods"
              labelHidden
              size="small"
              type="number"
              className="pg-amh-narrow"
              value={draft.evaluationPeriods}
              hasError={errors.evaluationPeriods !== undefined}
              onChange={(event) => change({ evaluationPeriods: event.target.value })}
            />
            <Text>consecutive period(s) of</Text>
            <SelectField
              label="Period"
              labelHidden
              size="small"
              value={String(draft.period)}
              onChange={(event) => change({ period: Number(event.target.value) as AlarmPeriod })}
            >
              {ALARM_PERIODS.map((period) => (
                <option key={period} value={period}>
                  {ALARM_PERIOD_LABELS[period]}
                </option>
              ))}
            </SelectField>
          </div>
          {(errors.threshold ?? errors.evaluationPeriods) && (
            <Text variation="error">{errors.threshold ?? errors.evaluationPeriods}</Text>
          )}
        </fieldset>
        {create.isError && (
          <Alert variation="error" heading="Failed to create the alarm">
            {create.error.message}
          </Alert>
        )}
      </div>
    </AmplifyDialog>
  );
}

interface EmailRowsProps {
  emails: string[];
  errors: (string | undefined)[];
  listError: string | undefined;
  onChange: (emails: string[]) => void;
}

function EmailRows({ emails, errors, listError, onChange }: EmailRowsProps) {
  return (
    <div className="pg-amh-stack pg-amh-stack--small">
      <Text>Email address</Text>
      {emails.map((email, index) => {
        const label = `Alarm notification email ${index + 1}`;
        const error = errors[index];
        return (
          <div key={index} className="pg-amh-row pg-amh-row--with-remove pg-amh-row--one">
            <TextField
              label={label}
              labelHidden
              type="email"
              placeholder="user@domain.com"
              value={email}
              hasError={error !== undefined}
              errorMessage={error}
              onChange={(event) =>
                onChange(
                  emails.map((value, position) =>
                    position === index ? event.target.value : value,
                  ),
                )
              }
            />
            <Button
              aria-label={`Remove ${label.toLowerCase()}`}
              onClick={() => onChange(emails.filter((_value, position) => position !== index))}
            >
              <Icon name="trash-2" size={16} />
              Remove
            </Button>
          </div>
        );
      })}
      {listError && <Text variation="error">{listError}</Text>}
      <Button
        isFullWidth
        isDisabled={emails.length >= MAX_EMAILS}
        onClick={() => onChange([...emails, ''])}
      >
        <Icon name="plus" size={16} />
        Add new
      </Button>
    </div>
  );
}
