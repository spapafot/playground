import { describe, expect, it } from 'vitest';

import {
  buildDeliveryLoggingChanges,
  DEFAULT_DELIVERY_LOGGING_VALUES,
  type DeliveryLoggingValues,
  deliveryLoggingValuesFrom,
  needsNewLoggingRoles,
  validateDeliveryLogging,
} from './delivery-logging-model';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/SNSFeedback';
const sqsLogging: DeliveryLoggingValues = {
  protocols: ['SQS'],
  successSampleRate: '50',
  roleMode: 'existing',
  successRoleArn: ROLE_ARN,
  failureRoleArn: ROLE_ARN,
};

describe('delivery logging form', () => {
  it('should prefill the protocols, the rate and the roles of a topic', () => {
    const values = deliveryLoggingValuesFrom([
      {
        protocol: 'SQS',
        successRoleArn: ROLE_ARN,
        failureRoleArn: null,
        successSampleRate: 50,
      },
    ]);

    expect(values).toEqual({ ...sqsLogging, failureRoleArn: '' });
  });

  it('should clear the roles of a protocol that is no longer logged', () => {
    const changes = buildDeliveryLoggingChanges(
      sqsLogging,
      { ...sqsLogging, protocols: [] },
      'Standard',
    );

    expect(changes).toEqual({ SQSSuccessFeedbackRoleArn: '', SQSFailureFeedbackRoleArn: '' });
  });

  it('should send only what changed', () => {
    const changes = buildDeliveryLoggingChanges(
      sqsLogging,
      { ...sqsLogging, successSampleRate: '10' },
      'Standard',
    );

    expect(changes).toEqual({ SQSSuccessFeedbackSampleRate: '10' });
  });

  it('should ignore protocols that a FIFO topic cannot deliver to', () => {
    const values: DeliveryLoggingValues = {
      ...DEFAULT_DELIVERY_LOGGING_VALUES,
      protocols: ['Lambda'],
    };

    expect(needsNewLoggingRoles(values, 'Standard')).toBe(true);
    expect(needsNewLoggingRoles(values, 'FIFO')).toBe(false);
  });

  it.each([
    ['a rate over 100', { successSampleRate: '101' }, 'successSampleRate'],
    ['no role at all', { successRoleArn: '', failureRoleArn: '' }, 'successRoleArn'],
    ['a role name instead of an ARN', { failureRoleArn: 'SNSFeedback' }, 'failureRoleArn'],
  ])('should refuse %s', (_case, changes, field) => {
    expect(Object.keys(validateDeliveryLogging({ ...sqsLogging, ...changes }, 'Standard'))).toEqual(
      [field],
    );
  });
});
