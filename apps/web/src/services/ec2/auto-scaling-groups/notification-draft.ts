import { NOTIFICATION_TYPE_LABELS } from './asg-format';
import type { GroupNotification } from './auto-scaling-groups-types';

export interface NotificationDraft {
  topicArn: string | null;
  types: string[];
}

export type NotificationErrors = Partial<Record<keyof NotificationDraft, string>>;

/** Every event, as the console preselects them. */
export function createNotificationDraft(): NotificationDraft {
  return { topicArn: null, types: Object.keys(NOTIFICATION_TYPE_LABELS) };
}

/** usedTopicArns: a second notification for a topic would replace the events of the first. */
export function validateNotification(
  draft: NotificationDraft,
  usedTopicArns: readonly string[] = [],
): NotificationErrors {
  const errors: NotificationErrors = {};
  if (!draft.topicArn) errors.topicArn = 'Choose an SNS topic.';
  else if (usedTopicArns.includes(draft.topicArn)) {
    errors.topicArn = 'The group already has a notification for this topic.';
  }
  if (draft.types.length === 0) errors.types = 'Choose at least one event type.';
  return errors;
}

/** Call after validateNotification found no errors. */
export function toNotification(draft: NotificationDraft): GroupNotification {
  return { topicArn: draft.topicArn ?? '', types: draft.types };
}
