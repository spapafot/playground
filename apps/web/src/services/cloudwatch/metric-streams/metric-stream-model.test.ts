import { describe, expect, it } from 'vitest';

import {
  createMetricStreamValues,
  firehoseStreamName,
  reapplyMetricStreamEdits,
  toCreateMetricStreamInput,
  toMetricStreamValues,
  validateMetricStream,
  type MetricStreamFormValues,
} from './metric-stream-model';
import { createStream, FIREHOSE_ARN, ROLE_ARN } from './metric-streams-test-data';

const NO_REFUSALS = { names: [], roleNames: [] };

function values(overrides: Partial<MetricStreamFormValues> = {}): MetricStreamFormValues {
  return {
    ...createMetricStreamValues('MetricStreams-FirehosePutRecords_ab12'),
    name: 'lc-all',
    firehoseArn: FIREHOSE_ARN,
    ...overrides,
  };
}

describe('metric stream model', () => {
  it('should accept a complete stream and build the request', () => {
    // Arrange
    const form = values({
      filterMode: 'exclude',
      filters: [{ namespace: ' AWS/SQS ', metricNames: 'NumberOfMessagesSent, , Age ' }],
      additionalStatistics: [{ namespace: 'App', metricName: 'Latency', statistics: 'p99, IQM' }],
      tags: [{ key: 'team', value: 'web' }],
    });

    // Act
    const errors = validateMetricStream(form, {
      isCreate: true,
      existingNames: [],
      refused: NO_REFUSALS,
    });
    const input = toCreateMetricStreamInput(form);

    // Assert
    expect(errors).toEqual({});
    expect(input).toEqual({
      name: 'lc-all',
      firehoseArn: FIREHOSE_ARN,
      role: { newRoleName: 'MetricStreams-FirehosePutRecords_ab12' },
      outputFormat: 'json',
      filterMode: 'exclude',
      filters: [{ namespace: 'AWS/SQS', metricNames: ['NumberOfMessagesSent', 'Age'] }],
      additionalStatistics: [
        { namespace: 'App', metricName: 'Latency', statistics: ['p99', 'IQM'] },
      ],
      tags: { team: 'web' },
    });
  });

  it('should explain each invalid setting in plain words', () => {
    // Arrange
    const form = values({
      name: 'lc all',
      firehoseArn: 'arn:aws:kinesis:us-east-1:000000000000:stream/lc',
      role: { mode: 'existing', roleArn: null },
      filterMode: 'include',
      filters: [
        { namespace: 'App', metricNames: '' },
        { namespace: 'App', metricNames: '' },
      ],
      additionalStatistics: [{ namespace: '', metricName: 'Latency', statistics: 'Average' }],
    });

    // Act
    const errors = validateMetricStream(form, {
      isCreate: true,
      existingNames: [],
      refused: NO_REFUSALS,
    });

    // Assert
    expect(errors).toEqual({
      name: 'The name can contain only letters, numbers, hyphens (-) and underscores (_).',
      firehoseArn:
        'Enter a Firehose stream ARN, such as arn:aws:firehose:us-east-1:<account id>:deliverystream/<name>.',
      role: 'Choose a service role.',
      filterRows: { 1: 'This namespace is already listed.' },
      statisticRows: {
        0: {
          namespace: 'Enter a namespace.',
          statistics:
            'Enter percentiles or other extended statistics, such as p99, TM(10%:90%) or IQM. The basic statistics are always streamed.',
        },
      },
    });
  });

  it('should refuse a taken stream name and a refused role name', () => {
    // Arrange
    const form = values({ role: { mode: 'new', roleName: 'taken-role' } });

    // Act
    const errors = validateMetricStream(form, {
      isCreate: true,
      existingNames: ['lc-all'],
      refused: { names: [], roleNames: ['taken-role'] },
    });

    // Assert
    expect(errors.name).toBe('A metric stream with this name already exists.');
    expect(errors.role).toBe(
      'A role with this name already exists. Enter another name or use the existing role.',
    );
  });

  it('should ask for a namespace when an include list is empty', () => {
    // Act
    const errors = validateMetricStream(values({ filterMode: 'include', filters: [] }), {
      isCreate: true,
      existingNames: [],
      refused: NO_REFUSALS,
    });

    // Assert
    expect(errors.filters).toBe('Add at least one namespace.');
  });

  it('should fill the edit form from a stream with its existing role', () => {
    // Act
    const form = toMetricStreamValues(createStream());

    // Assert
    expect(form).toMatchObject({
      role: { mode: 'existing', roleArn: ROLE_ARN },
      filters: [{ namespace: 'AWS/Lambda', metricNames: 'Errors, Duration' }],
      additionalStatistics: [
        { namespace: 'AWS/Lambda', metricName: 'Duration', statistics: 'p99, p50' },
      ],
    });
  });

  it('should name the Firehose stream of an ARN', () => {
    expect(firehoseStreamName(FIREHOSE_ARN)).toBe('lc-metrics');
    expect(firehoseStreamName('unexpected')).toBe('unexpected');
  });
});

describe('reapplyMetricStreamEdits', () => {
  const role = { mode: 'existing' as const, roleArn: 'arn:aws:iam::000000000000:role/a' };
  const otherRole = { mode: 'existing' as const, roleArn: 'arn:aws:iam::000000000000:role/b' };
  const statistics = [{ namespace: 'AWS/SQS', metricName: 'Age', statistics: 'tm99' }];
  const opened = values({ firehoseArn: 'firehose-a', role, outputFormat: 'opentelemetry1.0' });

  it('should keep the role with the delivery stream that the user chose', () => {
    const current = { ...opened, firehoseArn: 'firehose-b' };
    const reopened = { ...opened, role: otherRole, additionalStatistics: statistics };

    expect(reapplyMetricStreamEdits(opened, current, reopened)).toEqual({
      ...current,
      additionalStatistics: statistics,
    });
  });

  it('should keep the statistics with the output format that the user chose', () => {
    const current: MetricStreamFormValues = { ...opened, outputFormat: 'json' };
    const reopened = { ...opened, role: otherRole, additionalStatistics: statistics };

    expect(reapplyMetricStreamEdits(opened, current, reopened)).toEqual({
      ...current,
      role: otherRole,
    });
  });
});
