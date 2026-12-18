import type {
  EventNotification,
  EventNotificationInput,
  NotificationDestinationType,
} from '../s3-types';

const MAX_NAME_LENGTH = 255;

/** Each destination type keeps its own ARN, so switching between them loses nothing. */
export interface NotificationDraft {
  name: string;
  prefix: string;
  suffix: string;
  events: string[];
  destinationType: NotificationDestinationType;
  arns: Record<NotificationDestinationType, string>;
}

export interface NotificationErrors {
  name?: string;
  events?: string;
  destination?: string;
}

const NO_ARNS: NotificationDraft['arns'] = { lambda: '', sns: '', sqs: '' };

export function toNotificationDraft(
  notification: EventNotification | undefined,
): NotificationDraft {
  if (!notification) {
    const destinationType = 'lambda';
    return { name: '', prefix: '', suffix: '', events: [], destinationType, arns: NO_ARNS };
  }
  const { destinationArn, destinationType, ...fields } = notification;
  return { ...fields, destinationType, arns: { ...NO_ARNS, [destinationType]: destinationArn } };
}

function getNameError(name: string, takenNames: string[]): string | undefined {
  if (!name) return 'Enter an event name.';
  if (name.length > MAX_NAME_LENGTH) return `Use up to ${MAX_NAME_LENGTH} characters.`;
  return takenNames.includes(name) ? `An event named "${name}" already exists.` : undefined;
}

export function getNotificationErrors(
  draft: NotificationDraft,
  takenNames: string[],
): NotificationErrors {
  const errors: NotificationErrors = {};
  const nameError = getNameError(draft.name.trim(), takenNames);
  if (nameError) errors.name = nameError;
  if (draft.events.length === 0) errors.events = 'Choose at least one event type.';
  if (!draft.arns[draft.destinationType].trim().startsWith('arn:')) {
    errors.destination = 'Choose a destination or enter its ARN.';
  }
  return errors;
}

export function toNotificationInput(draft: NotificationDraft): EventNotificationInput {
  return {
    name: draft.name.trim(),
    events: draft.events,
    prefix: draft.prefix,
    suffix: draft.suffix,
    destinationArn: draft.arns[draft.destinationType].trim(),
  };
}
