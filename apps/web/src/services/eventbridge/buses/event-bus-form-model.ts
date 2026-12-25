import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { fromTagMap, type TagDraft, toTagMap } from '../../../utils/tags';
import {
  chosenLogGroupName,
  LOG_LEVEL_LABELS,
  type LoggingDraft,
  logGroupNameError,
  NO_LOGGING,
  toLoggingDraft,
} from '../components/logging-draft';
import { DEFAULT_EVENT_BUS_NAME } from '../eventbridge-paths';
import { toKeyErrors, validateEventBridgeTags } from '../eventbridge-tags';
import type {
  CreateEventBusInput,
  EventBusDetail,
  EventBusSettingsInput,
} from '../eventbridge-types';
import { arnError } from '../targets/arn-error';
import type { DeadLetterQueueDraft } from '../targets/DeadLetterQueueFields';
import { customKeyError } from '../components/custom-key';

const MAX_NAME_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 512;
const NAME_CHARACTERS = /^[A-Za-z0-9._-]+$/;
const RESERVED_NAME_PREFIX = 'aws.';
const DEFAULT_LOG_GROUP_PREFIX = '/aws/vendedlogs/events/event-bus/';

export const NAME_CONSTRAINT_TEXT =
  'Event bus names can have 1 to 256 characters. Valid characters are a-z, A-Z, 0-9, ' +
  'periods (.), hyphens (-) and underscores (_).';
export const DESCRIPTION_CONSTRAINT_TEXT = 'Maximum 512 characters.';

export interface EventBusFormValues {
  name: string;
  description: string;
  /** Whether "Customize encryption settings" is ticked. */
  usesCustomKey: boolean;
  /** Empty while AWS's own key encrypts the events. */
  kmsKeyIdentifier: string;
  deadLetterQueue: DeadLetterQueueDraft;
  logging: LoggingDraft;
  tags: TagDraft[];
}

export interface EventBusFormErrors {
  name?: string;
  description?: string;
  kmsKey?: string;
  deadLetterQueueArn?: string;
  logGroupName?: string;
  tagKeys: Record<number, string>;
}

export function createEventBusFormValues(): EventBusFormValues {
  return {
    name: '',
    description: '',
    usesCustomKey: false,
    kmsKeyIdentifier: '',
    deadLetterQueue: { usesDeadLetterQueue: false, deadLetterQueueArn: '' },
    logging: NO_LOGGING,
    tags: [],
  };
}

/** Prefills the form from an existing bus for Edit event bus. */
export function eventBusToFormValues(eventBus: EventBusDetail): EventBusFormValues {
  const { logging, deadLetterQueueArn } = eventBus;
  return {
    name: eventBus.name,
    description: eventBus.description ?? '',
    usesCustomKey: Boolean(eventBus.kmsKeyIdentifier),
    kmsKeyIdentifier: eventBus.kmsKeyIdentifier ?? '',
    deadLetterQueue: {
      usesDeadLetterQueue: deadLetterQueueArn !== null,
      deadLetterQueueArn: deadLetterQueueArn ?? '',
    },
    logging: toLoggingDraft(logging, logging?.includesDetail ?? false),
    tags: fromTagMap(eventBus.tags),
  };
}

/** The user's changes, put into the event bus as somebody else saved it meanwhile. */
export function reapplyEventBusEdits(
  opened: EventBusFormValues,
  current: EventBusFormValues,
  reopened: EventBusFormValues,
): EventBusFormValues {
  return reapplyFields(opened, current, reopened, [['usesCustomKey', 'kmsKeyIdentifier']]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeEventBus(values: EventBusFormValues): FieldTexts {
  const { deadLetterQueue, logging } = values;
  const logGroupName = chosenLogGroupName(logging, suggestedEventBusLogGroup(values));
  return {
    Description: values.description,
    'AWS KMS key': values.usesCustomKey ? values.kmsKeyIdentifier : 'AWS owned key',
    'Dead-letter queue': deadLetterQueue.usesDeadLetterQueue
      ? deadLetterQueue.deadLetterQueueArn
      : '',
    'Log level': LOG_LEVEL_LABELS[logging.level],
    'Event detail in the log': logging.includesData ? 'Included' : '',
    'CloudWatch log group': (logging.level !== 'OFF' && logGroupName) || '',
  };
}

export function suggestedEventBusLogGroup({ name }: EventBusFormValues): string {
  return `${DEFAULT_LOG_GROUP_PREFIX}${name.trim()}`;
}

function validateName(name: string): string | undefined {
  if (!name) return 'Enter an event bus name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `Event bus names can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (!NAME_CHARACTERS.test(name)) {
    return (
      'Event bus names can only contain a-z, A-Z, 0-9, periods (.), hyphens (-) and ' +
      'underscores (_).'
    );
  }
  if (name === DEFAULT_EVENT_BUS_NAME) {
    return 'The name "default" is reserved for the default event bus.';
  }
  if (name.startsWith(RESERVED_NAME_PREFIX)) return 'Event bus names can\'t start with "aws.".';
  return undefined;
}

export function validateEventBusForm(
  values: EventBusFormValues,
  mode: 'create' | 'edit',
): EventBusFormErrors {
  const { usesDeadLetterQueue, deadLetterQueueArn } = values.deadLetterQueue;
  return {
    // The name of an existing bus can't change, and "default" is one of them
    name: mode === 'create' ? validateName(values.name.trim()) : undefined,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    kmsKey: customKeyError(values.usesCustomKey, values.kmsKeyIdentifier),
    deadLetterQueueArn: usesDeadLetterQueue
      ? arnError(deadLetterQueueArn, 'Choose a queue or enter its ARN.')
      : undefined,
    logGroupName: logGroupNameError(values.logging, suggestedEventBusLogGroup(values)),
    tagKeys: toKeyErrors(validateEventBridgeTags(values.tags)),
  };
}

export function hasEventBusFormErrors({ tagKeys, ...errors }: EventBusFormErrors): boolean {
  return (
    Object.values(errors).some((error) => error !== undefined) || Object.keys(tagKeys).length > 0
  );
}

/** Leaves out the optional fields the user did not fill in, which clears them on an update. */
export function buildEventBusSettings(values: EventBusFormValues): EventBusSettingsInput {
  const description = values.description.trim();
  const kmsKeyIdentifier = values.kmsKeyIdentifier.trim();
  const { usesDeadLetterQueue, deadLetterQueueArn } = values.deadLetterQueue;
  const { level, includesData } = values.logging;
  return {
    ...(description ? { description } : {}),
    ...(kmsKeyIdentifier ? { kmsKeyIdentifier } : {}),
    ...(usesDeadLetterQueue ? { deadLetterQueueArn: deadLetterQueueArn.trim() } : {}),
    ...(level === 'OFF'
      ? {}
      : {
          logging: {
            level,
            includesDetail: includesData,
            logGroupName: chosenLogGroupName(values.logging, suggestedEventBusLogGroup(values)),
          },
        }),
  };
}

export function buildCreateEventBusInput(values: EventBusFormValues): CreateEventBusInput {
  return {
    name: values.name.trim(),
    ...buildEventBusSettings(values),
    ...(values.tags.length > 0 ? { tags: toTagMap(values.tags) } : {}),
  };
}
