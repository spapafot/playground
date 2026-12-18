import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';
import type {
  EventNotification,
  EventNotificationInput,
  NotificationDestinationType,
} from '../s3-types';

const MAX_NAME_LENGTH = 255;
const ARN_PREFIX = 'arn:';
/** A function name with an optional version or alias, as Lambda takes it in an ARN. */
const FUNCTION_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}(:[A-Za-z0-9$_-]{1,128})?$/;
const LAMBDA_ARN_PREFIX = `arn:aws:lambda:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:function:`;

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

function getDestinationError(draft: NotificationDraft): string | undefined {
  const destination = draft.arns[draft.destinationType].trim();
  if (draft.destinationType !== 'lambda') {
    return destination.startsWith(ARN_PREFIX)
      ? undefined
      : 'Choose a destination or enter its ARN.';
  }
  const isValid = destination.startsWith(ARN_PREFIX) || FUNCTION_NAME_PATTERN.test(destination);
  return isValid ? undefined : 'Choose a function, or enter a function name or ARN.';
}

/** S3 takes the function by its ARN only; a name is a function of this account and Region. */
function toDestinationArn(draft: NotificationDraft): string {
  const destination = draft.arns[draft.destinationType].trim();
  const isFunctionName = draft.destinationType === 'lambda' && !destination.startsWith(ARN_PREFIX);
  return isFunctionName ? `${LAMBDA_ARN_PREFIX}${destination}` : destination;
}

export function getNotificationErrors(
  draft: NotificationDraft,
  takenNames: string[],
): NotificationErrors {
  const errors: NotificationErrors = {};
  const nameError = getNameError(draft.name.trim(), takenNames);
  if (nameError) errors.name = nameError;
  if (draft.events.length === 0) errors.events = 'Choose at least one event type.';
  const destinationError = getDestinationError(draft);
  if (destinationError) errors.destination = destinationError;
  return errors;
}

export function toNotificationInput(draft: NotificationDraft): EventNotificationInput {
  return {
    name: draft.name.trim(),
    events: draft.events,
    prefix: draft.prefix,
    suffix: draft.suffix,
    destinationArn: toDestinationArn(draft),
  };
}
