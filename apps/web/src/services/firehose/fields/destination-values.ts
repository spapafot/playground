import { errorsOfChanges, type FieldTexts, keepStored } from '../../../utils/edited-form';
import { enabledLabel, formatSeconds, NOT_ENABLED } from '../firehose-format';
import type {
  ContentEncoding,
  Deaggregation,
  Destination,
  DestinationInput,
  HttpDestination,
  HttpDestinationInput,
  S3Destination,
} from '../firehose-types';
import { readDelimiter, showDelimiter } from './delimiter-text';
import { DEFAULT_RETRY_SECONDS, findNumberError, RETRY_RANGE } from './number-range';
import {
  buildPartitionQuery,
  functionKeysIn,
  parsePartitionQuery,
  type PartitionKey,
  queryKeysIn,
} from './partition-query';
import {
  type BufferLimits,
  DEFAULT_BUFFER_INTERVAL,
  DEFAULT_BUFFER_SIZE,
  DELIVERY_LIMITS,
  describeS3Delivery,
  ERROR_PREFIX_ERROR,
  ERROR_TYPE_EXPRESSION,
  findS3DeliveryErrors,
  NEW_S3_DELIVERY,
  PARTITIONED_LIMITS,
  S3_DELIVERY_ERROR_SOURCES,
  type S3DeliveryErrors,
  type S3DeliveryValues,
  toS3Delivery,
  toS3DeliveryValues,
} from './s3-delivery-values';

export const DEFAULT_TIME_ZONE = 'UTC';

export type DeaggregationChoice = 'none' | Deaggregation['type'];

export interface S3DestinationValues extends S3DeliveryValues {
  type: 'S3';
  fileExtension: string;
  timeZone: string;
  newLineDelimiter: boolean;
  isPartitioned: boolean;
  deaggregation: DeaggregationChoice;
  delimiter: string;
  hasInlineParsing: boolean;
  partitionKeys: PartitionKey[];
  /** A stored query that is no plain list of keys, edited as it is. Null for the list of keys. */
  customQuery: string | null;
  retrySeconds: string;
}

export interface HttpDestinationValues {
  type: 'HttpEndpoint';
  url: string;
  endpointName: string;
  accessKey: string;
  contentEncoding: ContentEncoding;
  attributes: { name: string; value: string }[];
  retrySeconds: string;
  bufferSizeMb: string;
  bufferIntervalSeconds: string;
  /** Not a field: the secret that holds the access key, when the stream has one. */
  secretArn?: string;
}

export type DestinationValues = S3DestinationValues | HttpDestinationValues;

export interface S3DestinationErrors extends S3DeliveryErrors {
  fileExtension?: string;
  delimiter?: string;
  /** By the position of the key. */
  partitionKeys?: { name?: string; expression?: string }[];
  customQuery?: string;
  retrySeconds?: string;
}

export interface HttpDestinationErrors {
  url?: string;
  endpointName?: string;
  /** By the position of the parameter. */
  attributes?: (string | undefined)[];
  retrySeconds?: string;
  bufferSizeMb?: string;
  bufferIntervalSeconds?: string;
}

export const EMPTY_PARTITION_KEY: Readonly<PartitionKey> = { name: '', expression: '' };

export const NEW_S3_DESTINATION: Readonly<S3DestinationValues> = {
  type: 'S3',
  ...NEW_S3_DELIVERY,
  fileExtension: '',
  timeZone: DEFAULT_TIME_ZONE,
  newLineDelimiter: false,
  isPartitioned: false,
  deaggregation: 'none',
  delimiter: '',
  hasInlineParsing: false,
  partitionKeys: [EMPTY_PARTITION_KEY],
  customQuery: null,
  retrySeconds: DEFAULT_RETRY_SECONDS,
};

export const NEW_HTTP_DESTINATION: Readonly<HttpDestinationValues> = {
  type: 'HttpEndpoint',
  url: '',
  endpointName: '',
  accessKey: '',
  contentEncoding: 'NONE',
  attributes: [],
  retrySeconds: DEFAULT_RETRY_SECONDS,
  bufferSizeMb: DEFAULT_BUFFER_SIZE,
  bufferIntervalSeconds: DEFAULT_BUFFER_INTERVAL,
};

export const HTTP_LIMITS: BufferLimits = {
  size: { min: 1, max: 64 },
  interval: { min: 0, max: 900 },
};

const FILE_EXTENSION_PATTERN = /^\.[0-9a-z!\-_.*'()]+$/;
const MAX_FILE_EXTENSION_LENGTH = 128;
const PARTITION_KEY_NAME_PATTERN = /^[\w-]+$/;
const HTTPS_URL_PATTERN = /^https:\/\/[^\s/]+/;
const MAX_ENDPOINT_NAME_LENGTH = 256;
const KEY_ONLY_ONCE = 'Enter each key only once.';

export function limitsOf({ isPartitioned }: Pick<S3DestinationValues, 'isPartitioned'>) {
  return isPartitioned ? PARTITIONED_LIMITS : DELIVERY_LIMITS;
}

export function toS3Values(destination: S3Destination): S3DestinationValues {
  const { deaggregation, partitionQuery } = destination;
  const keys = partitionQuery === null ? null : parsePartitionQuery(partitionQuery);
  return {
    type: 'S3',
    ...toS3DeliveryValues(destination),
    fileExtension: destination.fileExtension,
    timeZone: destination.timeZone,
    newLineDelimiter: destination.newLineDelimiter,
    isPartitioned: destination.isPartitioned,
    deaggregation: deaggregation?.type ?? 'none',
    delimiter: deaggregation?.type === 'DELIMITED' ? showDelimiter(deaggregation.delimiter) : '',
    hasInlineParsing: partitionQuery !== null,
    partitionKeys: keys ?? [EMPTY_PARTITION_KEY],
    customQuery: keys ? null : partitionQuery,
    retrySeconds: String(destination.partitioningRetrySeconds ?? DEFAULT_RETRY_SECONDS),
  };
}

export function toHttpValues(destination: HttpDestination): HttpDestinationValues {
  return {
    ...destination,
    accessKey: '',
    retrySeconds: String(destination.retrySeconds),
    bufferSizeMb: String(destination.bufferSizeMb),
    bufferIntervalSeconds: String(destination.bufferIntervalSeconds),
  };
}

function toDeaggregation(values: S3DestinationValues): Deaggregation | null {
  if (!values.isPartitioned || values.deaggregation === 'none') return null;
  return values.deaggregation === 'JSON'
    ? { type: 'JSON' }
    : { type: 'DELIMITED', delimiter: readDelimiter(values.delimiter) };
}

function toPartitionQuery(values: S3DestinationValues): string | null {
  if (!values.isPartitioned || !values.hasInlineParsing) return null;
  return values.customQuery ?? buildPartitionQuery(values.partitionKeys);
}

function toS3Destination(values: S3DestinationValues): S3Destination {
  return {
    type: 'S3',
    ...toS3Delivery(values),
    fileExtension: values.fileExtension.trim(),
    timeZone: values.timeZone,
    newLineDelimiter: values.newLineDelimiter,
    isPartitioned: values.isPartitioned,
    partitioningRetrySeconds: values.isPartitioned ? Number(values.retrySeconds) : null,
    deaggregation: toDeaggregation(values),
    partitionQuery: toPartitionQuery(values),
  };
}

function toHttpDestination(values: HttpDestinationValues): HttpDestinationInput {
  return {
    type: 'HttpEndpoint',
    url: values.url.trim(),
    endpointName: values.endpointName.trim(),
    contentEncoding: values.contentEncoding,
    attributes: values.attributes.map(({ name, value }) => ({ name: name.trim(), value })),
    retrySeconds: Number(values.retrySeconds),
    bufferSizeMb: Number(values.bufferSizeMb),
    bufferIntervalSeconds: Number(values.bufferIntervalSeconds),
    ...(values.accessKey && { accessKey: values.accessKey }),
  };
}

/** Call it only for values without an error. */
export function toDestination(values: DestinationValues): DestinationInput {
  return values.type === 'S3' ? toS3Destination(values) : toHttpDestination(values);
}

/** The destination to save: what the user left alone stays as it is stored. */
export function toEditedDestination(
  stored: Destination,
  opened: DestinationValues,
  values: DestinationValues,
): DestinationInput {
  return keepStored<Destination | DestinationInput>(
    stored,
    toDestination(opened),
    toDestination(values),
  ) as DestinationInput;
}

function findFileExtensionError(typed: string): string | undefined {
  const extension = typed.trim();
  if (!extension) return undefined;
  if (extension.length > MAX_FILE_EXTENSION_LENGTH) {
    return `The file extension can have up to ${MAX_FILE_EXTENSION_LENGTH} characters.`;
  }
  return FILE_EXTENSION_PATTERN.test(extension)
    ? undefined
    : "Start with a period and use only 0-9a-z!-_.*'().";
}

function findPartitionKeyErrors({ partitionKeys }: S3DestinationValues) {
  const errors = partitionKeys.map(({ name, expression }, index) => ({
    name: findPartitionKeyNameError(name.trim(), partitionKeys.slice(0, index)),
    expression: expression.trim() ? undefined : 'Enter a JQ expression.',
  }));
  return errors.some((error) => error.name ?? error.expression) ? errors : undefined;
}

function findPartitionKeyNameError(
  name: string,
  before: readonly PartitionKey[],
): string | undefined {
  if (!name) return 'Enter a key name.';
  if (!PARTITION_KEY_NAME_PATTERN.test(name))
    return 'Use only letters, numbers, underscores and hyphens.';
  return before.some((key) => key.name.trim() === name) ? KEY_ONLY_ONCE : undefined;
}

/** A key that nobody makes: Firehose takes the prefix, but then every record fails. */
function findPrefixKeyError(
  { prefix, hasInlineParsing, partitionKeys, customQuery }: S3DestinationValues,
  hasFunction: boolean,
): string | undefined {
  const queryKeys = queryKeysIn(prefix);
  const functionKeys = functionKeysIn(prefix);
  const [functionKey] = functionKeys;
  if (queryKeys.length === 0 && functionKey === undefined) {
    return 'Enter a prefix with a partition key, for example !{partitionKeyFromQuery:team}/ or !{partitionKeyFromLambda:team}/.';
  }
  if (functionKey !== undefined && !hasFunction) {
    return `The key "${functionKey}" comes from a Lambda function, but the data transformation is off.`;
  }
  const spacedKey = functionKeys.find((key) => key !== key.trim())?.trim();
  if (spacedKey !== undefined) {
    return `Enter the key "${spacedKey}" without spaces, for example !{partitionKeyFromLambda:${spacedKey}}/.`;
  }
  if (!hasInlineParsing) {
    return queryKeys.length > 0
      ? 'A prefix with partitionKeyFromQuery needs the inline parsing for JSON.'
      : undefined;
  }
  // The keys of a query in another form are not known
  if (customQuery !== null) return undefined;
  const names = partitionKeys.map(({ name }) => name.trim());
  const unknown = queryKeys.find((name) => !names.includes(name));
  return unknown === undefined
    ? undefined
    : `The key "${unknown}" is not one of the dynamic partitioning keys.`;
}

function findPartitioningErrors(
  values: S3DestinationValues,
  hasFunction: boolean,
): S3DestinationErrors {
  if (!values.isPartitioned) return {};
  const usesKeys = values.hasInlineParsing && values.customQuery === null;
  const prefix = findPrefixKeyError(values, hasFunction);
  return {
    // Without one, the error of any other prefix stays
    ...(prefix && { prefix }),
    // The prefix has a key in the end, so this one is needed even before the user typed the key
    ...(!values.errorPrefix.includes(ERROR_TYPE_EXPRESSION) && { errorPrefix: ERROR_PREFIX_ERROR }),
    delimiter:
      values.deaggregation === 'DELIMITED' && !values.delimiter
        ? 'Enter the delimiter.'
        : undefined,
    partitionKeys: usesKeys ? findPartitionKeyErrors(values) : undefined,
    customQuery:
      values.hasInlineParsing && values.customQuery?.trim() === '' ? 'Enter a query.' : undefined,
    retrySeconds: findNumberError(values.retrySeconds, RETRY_RANGE),
  };
}

const S3_ERROR_SOURCES = {
  ...S3_DELIVERY_ERROR_SOURCES,
  prefix: ['prefix', 'isPartitioned', 'hasInlineParsing', 'partitionKeys'],
  bufferSizeMb: ['bufferSizeMb', 'isPartitioned'],
  bufferIntervalSeconds: ['bufferIntervalSeconds', 'isPartitioned'],
  delimiter: ['delimiter', 'deaggregation', 'isPartitioned'],
  partitionKeys: ['partitionKeys', 'hasInlineParsing', 'isPartitioned'],
} as const;

interface S3DestinationContext {
  /** Whether a Lambda function transforms the records, which can make keys for the prefix. */
  hasFunction: boolean;
  /** For an edit: a stored value that the user left alone is no error. */
  opened?: S3DestinationValues;
}

export function findS3DestinationErrors(
  values: S3DestinationValues,
  { hasFunction, opened }: S3DestinationContext,
): S3DestinationErrors {
  const errors: S3DestinationErrors = {
    ...findS3DeliveryErrors(values, limitsOf(values)),
    fileExtension: findFileExtensionError(values.fileExtension),
    ...findPartitioningErrors(values, hasFunction),
  };
  return errorsOfChanges(errors, values, opened, S3_ERROR_SOURCES);
}

/** The endpoint gets only the last of two parameters with the same key. */
function findParameterErrors({ attributes }: HttpDestinationValues) {
  const names = attributes.map(({ name }) => name.trim());
  return names.map((name, index) => {
    if (!name) return 'Enter a key.';
    return names.indexOf(name) < index ? KEY_ONLY_ONCE : undefined;
  });
}

export function findHttpDestinationErrors(
  values: HttpDestinationValues,
  opened?: HttpDestinationValues,
): HttpDestinationErrors {
  const attributes = findParameterErrors(values);
  const errors: HttpDestinationErrors = {
    url: HTTPS_URL_PATTERN.test(values.url.trim())
      ? undefined
      : 'Enter a URL that begins with https://.',
    endpointName:
      values.endpointName.trim().length > MAX_ENDPOINT_NAME_LENGTH
        ? `The name can have up to ${MAX_ENDPOINT_NAME_LENGTH} characters.`
        : undefined,
    attributes: attributes.some(Boolean) ? attributes : undefined,
    retrySeconds: findNumberError(values.retrySeconds, RETRY_RANGE),
    bufferSizeMb: findNumberError(values.bufferSizeMb, HTTP_LIMITS.size),
    bufferIntervalSeconds: findNumberError(values.bufferIntervalSeconds, HTTP_LIMITS.interval),
  };
  return errorsOfChanges(errors, values, opened);
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function describeDeaggregation({ deaggregation, delimiter }: S3DestinationValues): string {
  if (deaggregation === 'none') return NOT_ENABLED;
  return deaggregation === 'JSON' ? 'JSON' : `Delimited by ${delimiter}`;
}

/** What the fields say, for the alert about a change that was made elsewhere. */
export function describeDestination(values: DestinationValues): FieldTexts {
  if (values.type === 'S3') {
    return {
      ...describeS3Delivery(values),
      'New line delimiter': enabledLabel(values.newLineDelimiter),
      'Multi record deaggregation': describeDeaggregation(values),
      'Inline parsing for JSON': toPartitionQuery(values) ?? NOT_ENABLED,
      'S3 bucket and S3 error output prefix time zone': values.timeZone,
      'Retry duration': formatSeconds(values.retrySeconds),
      'File extension format': values.fileExtension,
    };
  }
  return {
    'HTTP endpoint name': values.endpointName,
    'HTTP endpoint URL': values.url,
    'Content encoding': values.contentEncoding === 'GZIP' ? 'GZIP' : NOT_ENABLED,
    Parameters: values.attributes.map(({ name, value }) => `${name}=${value}`).join(', '),
    'Retry duration': formatSeconds(values.retrySeconds),
    'Buffer size': `${values.bufferSizeMb} MiB`,
    'Buffer interval': formatSeconds(values.bufferIntervalSeconds),
  };
}
