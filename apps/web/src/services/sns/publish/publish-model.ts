import { countUtf8Bytes } from '../../../utils/format';
import { formatMessageSize } from '../sns-format';
import type { PublishAttributeType, PublishInput } from '../sns-types';

export type MessageStructure = 'identical' | 'custom';

export interface PublishAttributeRow {
  /** Empty until the user picks a type. */
  type: PublishAttributeType | '';
  name: string;
  value: string;
}

export interface PublishFormValues {
  subject: string;
  messageGroupId: string;
  messageDeduplicationId: string;
  messageStructure: MessageStructure;
  /** Kept apart so switching the structure back and forth keeps what was typed. */
  identicalBody: string;
  customBody: string;
  attributes: PublishAttributeRow[];
}

export type PublishFormField = 'subject' | 'messageGroupId' | 'messageDeduplicationId' | 'body';

export interface PublishFormErrors {
  fields: Partial<Record<PublishFormField, string>>;
  /** Errors per attribute row, by row index. */
  attributeTypes: Record<number, string>;
  attributeNames: Record<number, string>;
  attributeValues: Record<number, string>;
}

/** What the form needs to know about the topic it publishes to. */
export interface PublishTopicSettings {
  isFifo: boolean;
  contentBasedDeduplication: boolean;
  /** In bytes. */
  maximumMessageSize: number;
}

export const ATTRIBUTE_TYPES: PublishAttributeType[] = [
  'String',
  'String.Array',
  'Number',
  'Binary',
];
export const MAX_MESSAGE_ATTRIBUTES = 10;
export const EMPTY_ATTRIBUTE_ROW: PublishAttributeRow = { type: '', name: '', value: '' };

const MAX_SUBJECT_LENGTH = 100;
const MAX_MESSAGE_ID_LENGTH = 128;
const MAX_ATTRIBUTE_NAME_LENGTH = 256;
const JSON_INDENT_SPACES = 2;
const BASE64_BLOCK_LENGTH = 4;
const PRINTABLE_ASCII_PATTERN = /^[\x20-\x7E]*$/;
const MESSAGE_ID_PATTERN = /^[A-Za-z0-9!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]*$/;
const ATTRIBUTE_NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

export const CONSTRAINTS = {
  subject: 'Maximum 100 printable ASCII characters',
  messageId: 'Maximum 128 characters. Can include alphanumeric characters and punctuation.',
};

/** The console's starting point for a custom payload: a fallback plus one entry per protocol. */
export const CUSTOM_PAYLOAD_TEMPLATE = JSON.stringify(
  {
    default: 'Sample fallback message',
    email: 'Sample message for email endpoints',
    'email-json': 'Sample message for email-json endpoints',
    sqs: 'Sample message for Amazon SQS endpoints',
    lambda: 'Sample message for AWS Lambda endpoints',
    http: 'Sample message for HTTP endpoints',
    https: 'Sample message for HTTPS endpoints',
    sms: 'Sample message for SMS endpoints',
    firehose: 'Sample message for Amazon Data Firehose endpoints',
  },
  null,
  JSON_INDENT_SPACES,
);

export function createDefaultValues(): PublishFormValues {
  return {
    subject: '',
    messageGroupId: '',
    messageDeduplicationId: '',
    messageStructure: 'identical',
    identicalBody: '',
    customBody: CUSTOM_PAYLOAD_TEMPLATE,
    attributes: [EMPTY_ATTRIBUTE_ROW],
  };
}

export function isDeduplicationIdRequired(settings: PublishTopicSettings): boolean {
  return settings.isFifo && !settings.contentBasedDeduplication;
}

function isBlankRow(row: PublishAttributeRow): boolean {
  return row.type === '' && row.name.trim() === '' && row.value === '';
}

function isJsonArray(text: string): boolean {
  try {
    return Array.isArray(JSON.parse(text));
  } catch {
    return false;
  }
}

function isBase64(text: string): boolean {
  return text.length % BASE64_BLOCK_LENGTH === 0 && BASE64_PATTERN.test(text);
}

function validateMessageId(
  value: string,
  isRequired: boolean,
  missingMessage: string,
): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return isRequired ? missingMessage : undefined;
  }
  if (trimmed.length > MAX_MESSAGE_ID_LENGTH || !MESSAGE_ID_PATTERN.test(trimmed)) {
    return CONSTRAINTS.messageId;
  }
  return undefined;
}

function validateSubject(subject: string): string | undefined {
  if (subject.length > MAX_SUBJECT_LENGTH || !PRINTABLE_ASCII_PATTERN.test(subject)) {
    return CONSTRAINTS.subject;
  }
  return undefined;
}

function hasDefaultEntry(parsed: unknown): boolean {
  return (
    typeof parsed === 'object' &&
    parsed !== null &&
    !Array.isArray(parsed) &&
    typeof (parsed as Record<string, unknown>).default === 'string'
  );
}

function validateCustomBody(body: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return `Invalid JSON: ${reason}`;
  }
  return hasDefaultEntry(parsed)
    ? undefined
    : 'A custom payload must be a JSON object with a "default" key that holds a string.';
}

function validateBody(
  values: PublishFormValues,
  settings: PublishTopicSettings,
): string | undefined {
  const body = messageBodyOf(values);
  if (!body.trim()) {
    return 'Enter a message body.';
  }
  if (countUtf8Bytes(body) > settings.maximumMessageSize) {
    return `The message can be at most ${formatMessageSize(settings.maximumMessageSize)}.`;
  }
  return values.messageStructure === 'custom' ? validateCustomBody(body) : undefined;
}

function validateAttributeValue(row: PublishAttributeRow): string | undefined {
  if (row.value === '') {
    return 'Enter an attribute value.';
  }
  if (row.type === 'Number' && (row.value.trim() === '' || !Number.isFinite(Number(row.value)))) {
    return 'Enter a number.';
  }
  if (row.type === 'String.Array' && !isJsonArray(row.value)) {
    return 'Enter a JSON array, for example ["value1", "value2"].';
  }
  if (row.type === 'Binary' && !isBase64(row.value)) {
    return 'Enter the binary value base64 encoded.';
  }
  return undefined;
}

function validateAttributeName(
  row: PublishAttributeRow,
  rows: PublishAttributeRow[],
  index: number,
): string | undefined {
  const name = row.name.trim();
  if (!name) {
    return 'Enter an attribute name.';
  }
  if (name.length > MAX_ATTRIBUTE_NAME_LENGTH || !ATTRIBUTE_NAME_PATTERN.test(name)) {
    return (
      'Attribute names can include alphanumeric characters, hyphens (-), underscores (_) ' +
      'and periods (.).'
    );
  }
  const isRepeated = rows.some(
    (other, otherIndex) => otherIndex < index && !isBlankRow(other) && other.name.trim() === name,
  );
  return isRepeated ? 'Attribute names must be unique.' : undefined;
}

function setIfPresent(target: Record<number, string>, index: number, message?: string): void {
  if (message) {
    target[index] = message;
  }
}

export function validatePublishForm(
  values: PublishFormValues,
  settings: PublishTopicSettings,
): PublishFormErrors {
  const fields: PublishFormErrors['fields'] = {};
  const subjectError = validateSubject(values.subject);
  const groupIdError = validateMessageId(
    values.messageGroupId,
    settings.isFifo,
    'Enter a message group ID.',
  );
  const deduplicationIdError = settings.isFifo
    ? validateMessageId(
        values.messageDeduplicationId,
        isDeduplicationIdRequired(settings),
        'Enter a message deduplication ID.',
      )
    : undefined;
  const bodyError = validateBody(values, settings);
  if (subjectError) fields.subject = subjectError;
  if (groupIdError) fields.messageGroupId = groupIdError;
  if (deduplicationIdError) fields.messageDeduplicationId = deduplicationIdError;
  if (bodyError) fields.body = bodyError;

  const errors: PublishFormErrors = {
    fields,
    attributeTypes: {},
    attributeNames: {},
    attributeValues: {},
  };
  values.attributes.forEach((row, index) => {
    if (isBlankRow(row)) {
      return;
    }
    setIfPresent(errors.attributeTypes, index, row.type ? undefined : 'Select an attribute type.');
    setIfPresent(
      errors.attributeNames,
      index,
      validateAttributeName(row, values.attributes, index),
    );
    setIfPresent(errors.attributeValues, index, validateAttributeValue(row));
  });
  return errors;
}

export function hasErrors(errors: PublishFormErrors): boolean {
  return [errors.fields, errors.attributeTypes, errors.attributeNames, errors.attributeValues].some(
    (group) => Object.keys(group).length > 0,
  );
}

export function messageBodyOf(values: PublishFormValues): string {
  return values.messageStructure === 'custom' ? values.customBody : values.identicalBody;
}

/** The POST body; leaves out every optional value that is empty. Expects validated values. */
export function buildPublishInput(
  values: PublishFormValues,
  settings: PublishTopicSettings,
): PublishInput {
  const subject = values.subject.trim();
  const messageGroupId = values.messageGroupId.trim();
  const messageDeduplicationId = settings.isFifo ? values.messageDeduplicationId.trim() : '';
  const attributes = values.attributes
    .filter((row) => !isBlankRow(row))
    .map((row) => ({
      name: row.name.trim(),
      type: row.type as PublishAttributeType,
      value: row.value,
    }));

  return {
    message: messageBodyOf(values),
    ...(subject ? { subject } : {}),
    ...(values.messageStructure === 'custom' ? { messageStructure: 'json' as const } : {}),
    ...(messageGroupId ? { messageGroupId } : {}),
    ...(messageDeduplicationId ? { messageDeduplicationId } : {}),
    ...(attributes.length > 0 ? { attributes } : {}),
  };
}
