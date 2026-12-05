import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ALARM_STATE_DISPLAY, ALARM_STATES } from '../alarm-format';
import { useSnsTopics } from '../alarms-queries';
import type { AlarmState } from '../alarms-types';
import { MAX_TOPICS_PER_STATE, type NotificationDraft } from './create-alarm-model';

/** Rows beyond five topics per state fail validation; this caps the total for all states. */
const MAX_NOTIFICATIONS = MAX_TOPICS_PER_STATE * ALARM_STATES.length;

const STATE_OPTIONS: SelectProps.Option[] = ALARM_STATES.map((state) => ({
  value: state,
  label: ALARM_STATE_DISPLAY[state].triggerLabel,
}));

interface ActionsStepProps {
  notifications: NotificationDraft[];
  errors: Array<string | null>;
  onChange: (notifications: NotificationDraft[]) => void;
}

/**
 * Step 2 of Create alarm (built without a capture): notifications to existing SNS topics, one
 * row per alarm state trigger and topic.
 */
export function ActionsStep({ notifications, errors, onChange }: ActionsStepProps) {
  const topicsQuery = useSnsTopics();
  const topicOptions: SelectProps.Option[] = (topicsQuery.data ?? []).map((topic) => ({
    value: topic.arn,
    label: topic.name,
    description: topic.arn,
  }));

  function updateNotification(index: number, changes: Partial<NotificationDraft>): void {
    onChange(
      notifications.map((notification, notificationIndex) =>
        notificationIndex === index ? { ...notification, ...changes } : notification,
      ),
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Send a notification to an SNS topic when the alarm changes state."
        >
          Notification
        </Header>
      }
    >
      <SpaceBetween size="m">
        {topicsQuery.error && (
          <Alert
            type="error"
            header="Failed to load SNS topics"
            action={<Button onClick={() => void topicsQuery.refetch()}>Retry</Button>}
          >
            {topicsQuery.error.message}
          </Alert>
        )}
        <AttributeEditor
          items={notifications}
          addButtonText="Add notification"
          removeButtonText="Remove"
          disableAddButton={notifications.length >= MAX_NOTIFICATIONS}
          empty="No notifications. The alarm changes state without notifying anyone."
          definition={[
            {
              label: 'Alarm state trigger',
              control: (notification, index) => (
                <Select
                  selectedOption={
                    STATE_OPTIONS.find((option) => option.value === notification.state) ?? null
                  }
                  options={STATE_OPTIONS}
                  ariaLabel={`Alarm state trigger ${index + 1}`}
                  onChange={({ detail }) =>
                    updateNotification(index, { state: detail.selectedOption.value as AlarmState })
                  }
                />
              ),
            },
            {
              label: 'Send a notification to the following SNS topic',
              control: (notification, index) => (
                <Select
                  selectedOption={
                    topicOptions.find((option) => option.value === notification.topicArn) ?? null
                  }
                  options={topicOptions}
                  placeholder="Select an existing SNS topic"
                  ariaLabel={`SNS topic ${index + 1}`}
                  filteringType="auto"
                  statusType={topicsQuery.isPending ? 'loading' : 'finished'}
                  loadingText="Loading topics"
                  empty="No SNS topics. Create a topic in Amazon SNS first."
                  onChange={({ detail }) =>
                    updateNotification(index, { topicArn: detail.selectedOption.value ?? null })
                  }
                />
              ),
              errorText: (_notification, index) => errors[index],
            },
          ]}
          onAddButtonClick={() => onChange([...notifications, { state: 'ALARM', topicArn: null }])}
          onRemoveButtonClick={({ detail }) =>
            onChange(notifications.filter((_notification, index) => index !== detail.itemIndex))
          }
        />
      </SpaceBetween>
    </Container>
  );
}
