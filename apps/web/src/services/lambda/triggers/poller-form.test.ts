import { describe, expect, it } from 'vitest';

import { createEventSourceMapping } from '../lambda-test-data';
import {
  newPollerDraft,
  POLLER_CAPABILITIES,
  pollerSourceOf,
  toPollerChanges,
  toPollerDraft,
  toPollerSettings,
  toPollerUpdate,
  validatePoller,
} from './poller-form';

const sqs = POLLER_CAPABILITIES.sqs;
const kinesis = POLLER_CAPABILITIES.kinesis;

describe('validatePoller', () => {
  it('should ask for a batch window when a queue batch holds more than 10 messages', () => {
    const draft = { ...newPollerDraft(sqs), batchSize: '11' };

    expect(validatePoller(draft, sqs).batchWindow).toMatch(/at least 1 second/);
    expect(validatePoller({ ...draft, batchWindow: '1' }, sqs)).toEqual({});
  });

  it('should refuse provisioned pollers whose maximum is below the minimum', () => {
    const draft = {
      ...newPollerDraft(sqs),
      isProvisioned: true,
      minimumPollers: '5',
      maximumPollers: '4',
    };

    expect(validatePoller(draft, sqs).maximumPollers).toBe(
      'The maximum cannot be lower than the minimum.',
    );
  });

  it('should refuse a filter that is not JSON and name its row', () => {
    const draft = { ...newPollerDraft(sqs), filters: ['{"body":{"a":[1]}}', '{'] };

    const { filterErrors } = validatePoller(draft, sqs);

    expect(filterErrors?.[0]).toBeUndefined();
    expect(filterErrors?.[1]).toBeTruthy();
  });

  it('should ignore stream settings for a queue', () => {
    const draft = { ...newPollerDraft(sqs), recordAge: '5' };

    expect(validatePoller(draft, sqs)).toEqual({});
    expect(validatePoller(draft, kinesis).recordAge).toMatch(/60 to 604800 seconds/);
  });
});

describe('toPollerUpdate', () => {
  it('should turn off every stream limit that was cleared', () => {
    const mapping = createEventSourceMapping('orders', {
      maximumRetryAttempts: 3,
      maximumRecordAgeInSeconds: 600,
      onFailureDestinationArn: 'arn:aws:sns:us-east-1:000000000000:failed',
    });
    const draft = { ...toPollerDraft(mapping), retryAttempts: '', recordAge: '', onFailureArn: '' };

    expect(toPollerUpdate(draft, kinesis)).toMatchObject({
      maximumRetryAttempts: -1,
      maximumRecordAgeInSeconds: -1,
      onFailureDestinationArn: null,
    });
  });

  it('should drop the KMS key when no filter is left to encrypt', () => {
    const draft = {
      ...newPollerDraft(sqs),
      isFilterEncrypted: true,
      kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/1',
    };

    expect(toPollerUpdate(draft, sqs).kmsKeyArn).toBeNull();
  });
});

describe('toPollerChanges', () => {
  it('should send new filters with the ones that the form opened with', () => {
    // Arrange
    const mapping = createEventSourceMapping('orders', {
      state: 'Disabled',
      filterPatterns: ['{"a":[1]}'],
    });
    const draft = { ...toPollerDraft(mapping), filters: ['{"a":[1]}', '{"b":[2]}'] };

    // Act
    const changes = toPollerChanges(mapping, draft, POLLER_CAPABILITIES.sqs, mapping);

    // Assert
    expect(changes).toEqual({
      filterPatterns: ['{"a":[1]}', '{"b":[2]}'],
      loaded: { filterPatterns: ['{"a":[1]}'] },
    });
  });
});

describe('toPollerSettings', () => {
  it('should leave out everything that is off for a new mapping', () => {
    expect(toPollerSettings(newPollerDraft(sqs), sqs)).toEqual({
      enabled: false,
      batchSize: 10,
      maximumBatchingWindowInSeconds: 0,
    });
  });
});

describe('pollerSourceOf', () => {
  it('should know the sources with a form and no others', () => {
    expect(pollerSourceOf('arn:aws:kafka:us-east-1:000000000000:cluster/a/1')).toBe('kafka');
    expect(pollerSourceOf('arn:aws:rds:us-east-1:000000000000:cluster:docs')).toBeNull();
    expect(pollerSourceOf(null)).toBeNull();
  });
});
