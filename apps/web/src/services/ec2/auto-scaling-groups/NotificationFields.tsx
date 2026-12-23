import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../components/RouterLink';
import { snsPaths } from '../../sns/sns-paths';
import { lookupStatusProps } from '../components/network-select-status';
import { NOTIFICATION_TYPE_LABELS, notificationTypesLabel } from './asg-format';
import { useNotificationTopics } from './auto-scaling-groups-queries';
import type { NotificationDraft, NotificationErrors } from './notification-draft';

interface NotificationFieldsProps {
  draft: NotificationDraft;
  errors: NotificationErrors;
  /** The topic names the notification, so an edit keeps it. */
  isTopicFixed?: boolean;
  onChange: (draft: NotificationDraft) => void;
}

/** The SNS topic of an activity notification and the events it sends. */
export function NotificationFields({
  draft,
  errors,
  isTopicFixed = false,
  onChange,
}: NotificationFieldsProps) {
  const topics = useNotificationTopics();
  const options: SelectProps.Option[] = (topics.data ?? []).map((topic) => ({
    value: topic.topicArn,
    label: topic.name,
    description: topic.topicArn,
  }));
  const selected =
    options.find((option) => option.value === draft.topicArn) ??
    (draft.topicArn ? { value: draft.topicArn, label: draft.topicArn } : null);
  const otherTypes = draft.types.filter((type) => !(type in NOTIFICATION_TYPE_LABELS));

  return (
    <SpaceBetween size="l">
      <SpaceBetween size="xxs">
        <FormField
          label="SNS topic"
          errorText={errors.topicArn}
          secondaryControl={
            <Button
              iconName="refresh"
              ariaLabel="Refresh SNS topics"
              formAction="none"
              onClick={() => void topics.refetch()}
            />
          }
        >
          <Select
            placeholder="Select an SNS topic"
            filteringType="auto"
            empty="No SNS topics"
            disabled={isTopicFixed}
            options={options}
            selectedOption={selected}
            onChange={({ detail }) =>
              onChange({ ...draft, topicArn: detail.selectedOption.value ?? null })
            }
            {...lookupStatusProps(topics, 'Loading SNS topics')}
          />
        </FormField>
        <RouterLink href={snsPaths.createTopic}>Create a topic</RouterLink>
      </SpaceBetween>
      <FormField
        label="Event types"
        description="Notify subscribers whenever instances"
        constraintText={
          otherTypes.length > 0
            ? `Stays on as well: ${notificationTypesLabel(otherTypes)}.`
            : undefined
        }
        errorText={errors.types}
      >
        <SpaceBetween size="xxs">
          {Object.entries(NOTIFICATION_TYPE_LABELS).map(([type, label]) => (
            <Checkbox
              key={type}
              checked={draft.types.includes(type)}
              onChange={({ detail }) =>
                onChange({
                  ...draft,
                  types: detail.checked
                    ? [...draft.types, type]
                    : draft.types.filter((candidate) => candidate !== type),
                })
              }
            >
              {label}
            </Checkbox>
          ))}
        </SpaceBetween>
      </FormField>
    </SpaceBetween>
  );
}
