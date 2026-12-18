import { describe, expect, it } from 'vitest';

import {
  buildDeliverySettings,
  DEFAULT_DELIVERY_SETTINGS,
  deliverySettingsToDraft,
  formatEventAge,
  validateDeliverySettings,
} from './delivery-settings';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:failed';

describe('delivery settings', () => {
  it('should build the same settings it read into the form', () => {
    const settings = {
      maximumRetryAttempts: 3,
      maximumEventAgeInSeconds: 5400,
      deadLetterQueueArn: QUEUE_ARN,
    };

    expect(buildDeliverySettings(deliverySettingsToDraft(settings))).toEqual(settings);
  });

  it('should leave the dead-letter queue out when none is used', () => {
    const draft = { ...DEFAULT_DELIVERY_SETTINGS, deadLetterQueueArn: QUEUE_ARN };

    expect(buildDeliverySettings(draft)).toEqual({
      maximumRetryAttempts: 185,
      maximumEventAgeInSeconds: 86400,
    });
  });

  it.each([
    ['0', '0'],
    ['24', '1'],
    ['1.5', '0'],
  ])('should reject an age of %s hours and %s minutes', (ageHours, ageMinutes) => {
    const errors = validateDeliverySettings({
      ...DEFAULT_DELIVERY_SETTINGS,
      ageHours,
      ageMinutes,
    });

    expect(errors).toEqual({ age: 'Enter a time from 1 minute to 24 hours.' });
  });

  it('should need a queue ARN only when a dead-letter queue is chosen', () => {
    const draft = { ...DEFAULT_DELIVERY_SETTINGS, deadLetterQueueArn: 'failed' };

    expect(validateDeliverySettings(draft)).toEqual({});
    expect(validateDeliverySettings({ ...draft, usesDeadLetterQueue: true })).toHaveProperty(
      'deadLetterQueueArn',
    );
  });

  it.each([
    [86400, '24 hours'],
    [5400, '1 hour 30 minutes'],
    [60, '1 minute'],
  ])('should format %d seconds as %s', (seconds, text) => {
    expect(formatEventAge(seconds)).toBe(text);
  });
});
