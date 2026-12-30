import { describe, expect, it } from 'vitest';

import { FUNCTION_ARN, HTTP_DESTINATION, S3_DELIVERY, S3_DESTINATION } from '../firehose-test-data';
import type { S3Destination } from '../firehose-types';
import { findBackupErrors, toBackupValues, toEditedBackup } from './backup-values';
import {
  findHttpDestinationErrors,
  findS3DestinationErrors,
  hasErrors,
  type S3DestinationValues,
  toDestination,
  toEditedDestination,
  toHttpValues,
  toS3Values,
} from './destination-values';
import {
  findTransformationErrors,
  toEditedTransformation,
  toTransformationValues,
} from './transformation-values';

const s3Values = (changes: Partial<S3DestinationValues> = {}): S3DestinationValues => ({
  ...toS3Values(S3_DESTINATION),
  ...changes,
});

const PARTITIONED: Partial<S3DestinationValues> = {
  isPartitioned: true,
  errorPrefix: 'failed/!{firehose:error-output-type}/',
  bufferSizeMb: '64',
};

const errorsOf = (values: S3DestinationValues, opened?: S3DestinationValues) =>
  findS3DestinationErrors(values, { hasFunction: false, opened });

describe('the destination in Amazon S3', () => {
  it.each<[string, Partial<S3DestinationValues>, keyof S3DestinationValues]>([
    ['a bucket with a path', { bucketUri: 's3://lake/orders' }, 'bucketUri'],
    ['no bucket', { bucketUri: '' }, 'bucketUri'],
    [
      'a prefix with an expression and no error type',
      { prefix: 'y=!{timestamp:yyyy}/' },
      'errorPrefix',
    ],
    ['a buffer above 128 MiB', { bufferSizeMb: '129' }, 'bufferSizeMb'],
    ['an interval with a fraction', { bufferIntervalSeconds: '1.5' }, 'bufferIntervalSeconds'],
    ['a file extension without a period', { fileExtension: 'json' }, 'fileExtension'],
    ['a key by its alias', { usesKmsKey: true, kmsKeyArn: 'alias/lake' }, 'kmsKeyArn'],
    ['partitions with a small buffer', { isPartitioned: true }, 'bufferSizeMb'],
    ['partitions without a key in the prefix', { isPartitioned: true }, 'prefix'],
    [
      'partitions with an empty delimiter',
      { isPartitioned: true, deaggregation: 'DELIMITED' },
      'delimiter',
    ],
  ])('should refuse %s', (_case, changes, field) => {
    expect(errorsOf(s3Values(changes))).toHaveProperty(field, expect.anything());
  });

  it('should take a partitioned delivery with its keys', () => {
    const values = s3Values({
      ...PARTITIONED,
      hasInlineParsing: true,
      partitionKeys: [{ name: 'team', expression: '.team' }],
      prefix: '!{partitionKeyFromQuery:team}/',
    });

    expect(hasErrors(errorsOf(values))).toBe(false);
  });

  it.each([
    [{ hasInlineParsing: false }, /needs the inline parsing/],
    [{ partitionKeys: [{ name: 'group', expression: '.team' }] }, /"team" is not one of/],
    [{ customQuery: '. as $r | {team:$r.team}' }, undefined],
  ])('should name a key in the prefix that nobody makes, as with %j', (changes, message) => {
    const { prefix } = findS3DestinationErrors(
      s3Values({
        ...PARTITIONED,
        hasInlineParsing: true,
        partitionKeys: [{ name: 'team', expression: '.team' }],
        prefix: '!{partitionKeyFromQuery:team}/!{partitionKeyFromLambda:day}/',
        ...changes,
      }),
      { hasFunction: true },
    );

    if (message) expect(prefix).toMatch(message);
    else expect(prefix).toBeUndefined();
  });

  it.each([
    [true, undefined],
    [false, 'The key "day" comes from a Lambda function, but the data transformation is off.'],
  ])('should check a key of the function when it is turned on: %s', (hasFunction, message) => {
    const values = s3Values({ ...PARTITIONED, prefix: '!{partitionKeyFromLambda:day}/' });

    expect(findS3DestinationErrors(values, { hasFunction }).prefix).toBe(message);
  });

  it('should take a key of the query with spaces, which Firehose leaves out', () => {
    const values = s3Values({
      ...PARTITIONED,
      hasInlineParsing: true,
      partitionKeys: [{ name: 'team', expression: '.team' }],
      prefix: '!{partitionKeyFromQuery: team }/',
    });

    expect(errorsOf(values).prefix).toBeUndefined();
  });

  it('should refuse a key of the function with spaces, which Firehose never finds', () => {
    const values = s3Values({ ...PARTITIONED, prefix: '!{partitionKeyFromLambda: day}/' });

    expect(findS3DestinationErrors(values, { hasFunction: true }).prefix).toBe(
      'Enter the key "day" without spaces, for example !{partitionKeyFromLambda:day}/.',
    );
  });

  it('should ask for the prefix and for the error prefix of a partitioned delivery at once', () => {
    const values = s3Values({ ...PARTITIONED, prefix: '', errorPrefix: '' });

    expect(errorsOf(values)).toMatchObject({
      prefix: expect.stringMatching(/^Enter a prefix with a partition key/),
      errorPrefix: expect.stringContaining('!{firehose:error-output-type}'),
    });
  });

  it('should not let a stored value block another change', () => {
    const opened = s3Values({ bufferIntervalSeconds: '1000', prefix: '!{timestamp:yyyy}/' });

    expect(hasErrors(errorsOf({ ...opened, newLineDelimiter: true }, opened))).toBe(false);
    expect(errorsOf({ ...opened, bufferIntervalSeconds: '1001' }, opened)).toHaveProperty(
      'bufferIntervalSeconds',
    );
  });

  it('should keep a query as it is stored while the user leaves the keys alone', () => {
    const stored: S3Destination = {
      ...S3_DESTINATION,
      isPartitioned: true,
      partitioningRetrySeconds: null,
      partitionQuery: '{ team: .team }',
    };
    const opened = toS3Values(stored);

    const edited = toEditedDestination(stored, opened, { ...opened, compression: 'GZIP' });

    expect(edited).toEqual({ ...stored, compression: 'GZIP' });
  });

  it.each([
    ['a new line', '\\n', '\n'],
    ['a tab and a carriage return', '\\t\\r', '\t\r'],
    ['a backslash before an n', '\\\\n', '\\n'],
    ['a pipe', '|', '|'],
  ])('should show %s in the delimiter as it is typed', (_case, typed, delimiter) => {
    const stored: S3Destination = {
      ...S3_DESTINATION,
      isPartitioned: true,
      deaggregation: { type: 'DELIMITED', delimiter },
    };

    const opened = toS3Values(stored);
    const fromTyped = toDestination({ ...opened, delimiter: typed });

    expect(opened.delimiter).toBe(typed);
    expect(fromTyped).toMatchObject({ deaggregation: { type: 'DELIMITED', delimiter } });
  });

  it('should show a query that is no list of keys as it is', () => {
    const values = toS3Values({ ...S3_DESTINATION, partitionQuery: '. as $r | {team:$r.team}' });

    expect(values).toMatchObject({ customQuery: '. as $r | {team:$r.team}' });
  });
});

describe('the HTTP endpoint', () => {
  it('should send the access key only when one was typed', () => {
    const opened = toHttpValues(HTTP_DESTINATION);

    expect(toEditedDestination(HTTP_DESTINATION, opened, opened)).toEqual(HTTP_DESTINATION);
    expect(
      toEditedDestination(HTTP_DESTINATION, opened, { ...opened, accessKey: 'open-sesame' }),
    ).toEqual({ ...HTTP_DESTINATION, accessKey: 'open-sesame' });
  });

  it('should take each parameter only once, because the endpoint gets only the last', () => {
    const errors = findHttpDestinationErrors({
      ...toHttpValues(HTTP_DESTINATION),
      attributes: [
        { name: 'stage', value: 'one' },
        { name: 'team', value: 'web' },
        { name: 'stage ', value: 'two' },
      ],
    });

    expect(errors.attributes).toEqual([undefined, undefined, 'Enter each key only once.']);
  });

  it('should refuse an address without https, a parameter without a key and 65 MiB', () => {
    const errors = findHttpDestinationErrors({
      ...toHttpValues(HTTP_DESTINATION),
      url: 'http://collector.example.com',
      attributes: [
        { name: 'stage', value: '' },
        { name: ' ', value: 'x' },
      ],
      bufferSizeMb: '65',
    });

    expect(errors).toMatchObject({
      url: expect.any(String),
      attributes: [undefined, 'Enter a key.'],
      bufferSizeMb: 'Enter a whole number from 1 to 64.',
    });
  });
});

describe('the transformation', () => {
  const stored = {
    lambda: { functionArn: FUNCTION_ARN, bufferSizeMb: null, bufferIntervalSeconds: 0 },
    decompressesLogs: false,
    extractsMessages: false,
  };

  it('should keep a buffer that is left to Firehose', () => {
    const opened = toTransformationValues(stored);

    expect(
      toEditedTransformation(stored, opened, { ...opened, bufferIntervalSeconds: '30' }),
    ).toEqual({ ...stored, lambda: { ...stored.lambda, bufferIntervalSeconds: 30 } });
  });

  it('should need the ARN of a function and take a version or an alias', () => {
    const values = toTransformationValues(stored);
    const errorOf = (functionArn: string) =>
      findTransformationErrors({ ...values, functionArn }).functionArn;

    expect(errorOf('clean')).toBe('Choose a function or enter its ARN.');
    expect(errorOf(`${FUNCTION_ARN}:$LATEST`)).toBeUndefined();
    expect(errorOf(`${FUNCTION_ARN}:live`)).toBeUndefined();
  });

  it('should take 0.2 to 3 MB', () => {
    const values = toTransformationValues(stored);
    const errorOf = (bufferSizeMb: string) =>
      findTransformationErrors({ ...values, bufferSizeMb }).bufferSizeMb;

    expect([errorOf('0.2'), errorOf('3')]).toEqual([undefined, undefined]);
    expect(errorOf('0.1')).toBe('Enter a number from 0.2 to 3.');
    expect(errorOf('')).toBe('Enter a number from 0.2 to 3.');
  });
});

describe('the backup', () => {
  it('should check every field of a backup that is turned on', () => {
    const opened = toBackupValues({ mode: 'Disabled', settings: null });

    expect(findBackupErrors({ ...opened, mode: 'Enabled' }, opened)).toHaveProperty('bucketUri');
  });

  it('should need at least a minute for the interval', () => {
    const values = toBackupValues({ mode: 'Enabled', settings: S3_DELIVERY });

    expect(findBackupErrors({ ...values, bufferIntervalSeconds: '59' })).toHaveProperty(
      'bufferIntervalSeconds',
      'Enter a whole number from 60 to 900.',
    );
  });

  it('should save only the mode when nothing else changed', () => {
    const stored = { mode: 'FailedDataOnly', settings: S3_DELIVERY } as const;
    const opened = toBackupValues(stored);

    expect(toEditedBackup(stored, opened, { ...opened, mode: 'AllData' })).toEqual({
      mode: 'AllData',
      settings: S3_DELIVERY,
    });
  });
});
