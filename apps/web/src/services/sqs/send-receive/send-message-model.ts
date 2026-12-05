import type { QueueDetail, SendMessageInput } from '../../../api/types';
import { durationToSeconds, type DurationValue } from '../../../utils/duration';

export type MessageAttributeType = 'String' | 'Number';

export interface MessageAttributeRow {
  name: string;
  type: MessageAttributeType;
  customType: string;
  value: string;
}

export interface SendMessageValues {
  body: string;
  messageGroupId: string;
  messageDeduplicationId: string;
  deliveryDelay: DurationValue;
  attributes: MessageAttributeRow[];
}

export interface SendMessageErrors {
  body?: string;
  messageGroupId?: string;
  messageDeduplicationId?: string;
  deliveryDelay?: string;
  /** Errors per attribute row, by row index. */
  attributeNames: Record<number, string>;
  attributeValues: Record<number, string>;
}

/** What the form needs to know about the target queue. */
export interface SendMessageQueueTraits {
  isFifo: boolean;
  /** FIFO senders must provide a deduplication ID unless the queue derives it from the body. */
  requiresDeduplicationId: boolean;
}

export const MAX_MESSAGE_ATTRIBUTES = 10;
export const DELIVERY_DELAY_CONSTRAINT = 'Should be between 0 seconds and 15 minutes.';
export const ID_PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

const MAX_DELIVERY_DELAY_SECONDS = 900;
const FIFO_ID_PATTERN = /^[A-Za-z0-9!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]{1,128}$/;
const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

export function idConstraint(fieldName: string): string {
  return (
    `${fieldName} must be 1 to 128 characters. Valid characters are a-z, A-Z, 0-9, and ` +
    `punctuation (${ID_PUNCTUATION}).`
  );
}

export function getQueueTraits(queue: QueueDetail): SendMessageQueueTraits {
  const isFifo = queue.type === 'FIFO';
  return { isFifo, requiresDeduplicationId: isFifo && queue.contentBasedDeduplication !== true };
}

export function createEmptyMessage(): SendMessageValues {
  return {
    body: '',
    messageGroupId: '',
    messageDeduplicationId: '',
    deliveryDelay: { amount: '0', unit: 'seconds' },
    attributes: [],
  };
}

function validateAttributes(
  attributes: MessageAttributeRow[],
): Pick<SendMessageErrors, 'attributeNames' | 'attributeValues'> {
  const attributeNames: Record<number, string> = {};
  const attributeValues: Record<number, string> = {};
  const seenNames = new Set<string>();
  attributes.forEach((attribute, index) => {
    const name = attribute.name.trim();
    if (name === '') {
      attributeNames[index] = 'Attribute name is required.';
    } else if (seenNames.has(name)) {
      attributeNames[index] = 'Attribute names must be unique.';
    }
    seenNames.add(name);
    if (attribute.value === '') {
      attributeValues[index] = 'Attribute value is required.';
    } else if (attribute.type === 'Number' && !NUMBER_PATTERN.test(attribute.value.trim())) {
      attributeValues[index] = 'Enter a number.';
    }
  });
  return { attributeNames, attributeValues };
}

export function validateMessage(
  values: SendMessageValues,
  traits: SendMessageQueueTraits,
): SendMessageErrors {
  const errors: SendMessageErrors = validateAttributes(values.attributes);
  const groupId = values.messageGroupId;
  const deduplicationId = values.messageDeduplicationId;

  if (values.body === '') {
    errors.body = 'Message body is required.';
  }
  if (traits.isFifo && groupId === '') {
    errors.messageGroupId = 'Message group ID is required for FIFO queues.';
  } else if (groupId !== '' && !FIFO_ID_PATTERN.test(groupId)) {
    errors.messageGroupId = idConstraint('Message group ID');
  }
  if (traits.requiresDeduplicationId) {
    if (deduplicationId === '') {
      errors.messageDeduplicationId =
        'Message deduplication ID is required when content-based deduplication is off.';
    } else if (!FIFO_ID_PATTERN.test(deduplicationId)) {
      errors.messageDeduplicationId = idConstraint('Message deduplication ID');
    }
  }
  if (!traits.isFifo) {
    const delaySeconds = durationToSeconds(values.deliveryDelay);
    if (delaySeconds === null || delaySeconds > MAX_DELIVERY_DELAY_SECONDS) {
      errors.deliveryDelay = DELIVERY_DELAY_CONSTRAINT;
    }
  }
  return errors;
}

export function hasMessageErrors(errors: SendMessageErrors): boolean {
  const { attributeNames, attributeValues, ...fieldErrors } = errors;
  return (
    Object.keys(fieldErrors).length > 0 ||
    Object.keys(attributeNames).length > 0 ||
    Object.keys(attributeValues).length > 0
  );
}

/** Converts valid form values to the API request. */
export function buildSendMessageInput(
  values: SendMessageValues,
  traits: SendMessageQueueTraits,
): SendMessageInput {
  const delaySeconds = durationToSeconds(values.deliveryDelay) ?? 0;
  const attributes = Object.fromEntries(
    values.attributes.map((attribute) => {
      const customType = attribute.customType.trim();
      const dataType = customType ? `${attribute.type}.${customType}` : attribute.type;
      return [attribute.name.trim(), { dataType, stringValue: attribute.value }];
    }),
  );

  return {
    body: values.body,
    // SQS rejects a per-message delay on FIFO queues.
    ...(!traits.isFifo && delaySeconds > 0 ? { delaySeconds } : {}),
    ...(values.messageGroupId ? { messageGroupId: values.messageGroupId } : {}),
    ...(traits.requiresDeduplicationId
      ? { messageDeduplicationId: values.messageDeduplicationId }
      : {}),
    ...(values.attributes.length > 0 ? { attributes } : {}),
  };
}
