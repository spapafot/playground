import { describe, expect, it } from 'vitest';

import { createSubscriptionDetail, topicArnFor } from '../sns-test-data';
import {
  buildAttributeChanges,
  buildCreateInput,
  createDefaultValues,
  protocolOptionsFor,
  validateSubscriptionForm,
  valuesFromSubscription,
  type SubscriptionFormValues,
} from './subscription-form-model';

const TOPIC_ARN = topicArnFor('orders');
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders-queue';
const DLQ_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders-dlq';

function sqsValues(changes: Partial<SubscriptionFormValues> = {}): SubscriptionFormValues {
  return {
    ...createDefaultValues(TOPIC_ARN),
    protocol: 'sqs',
    endpoint: QUEUE_ARN,
    ...changes,
  };
}

describe('protocolOptionsFor', () => {
  it('should offer only Amazon SQS for a FIFO topic', () => {
    expect(protocolOptionsFor(topicArnFor('orders.fifo')).map((option) => option.label)).toEqual([
      'Amazon SQS',
    ]);
  });

  it('should offer every protocol in console order for a Standard topic', () => {
    expect(protocolOptionsFor(TOPIC_ARN).map((option) => option.value)).toEqual([
      'firehose',
      'sqs',
      'lambda',
      'email',
      'email-json',
      'http',
      'https',
      'application',
      'sms',
    ]);
  });
});

describe('validateSubscriptionForm', () => {
  it('should require a topic and a protocol', () => {
    const errors = validateSubscriptionForm(createDefaultValues(), 'create');

    expect(errors).toEqual({ topicArn: 'Enter a topic ARN.', protocol: 'Choose a protocol.' });
  });

  it.each([
    ['email', 'not-an-email', 'Enter a valid email address.'],
    ['http', 'https://example.com', 'Enter a URL that starts with http://.'],
    ['https', 'https://', 'Enter a URL that starts with https://.'],
    ['sqs', 'orders-queue', 'Enter an Amazon SQS queue ARN.'],
    ['sms', '5555550100', 'Enter a phone number in E.164 format, for example +15555550100.'],
  ] as const)('should reject the %s endpoint "%s"', (protocol, endpoint, message) => {
    const errors = validateSubscriptionForm(sqsValues({ protocol, endpoint }), 'create');

    expect(errors.endpoint).toBe(message);
  });

  it('should reject protocols other than SQS on a FIFO topic', () => {
    const values = sqsValues({ topicArn: topicArnFor('orders.fifo'), protocol: 'lambda' });

    const errors = validateSubscriptionForm(values, 'create');

    expect(errors.protocol).toBe('FIFO topics support only the Amazon SQS protocol.');
  });

  it('should require a filter policy that is a JSON object while the policy is on', () => {
    const values = sqsValues({ filterPolicyEnabled: true, filterPolicy: '["a"]' });

    const errors = validateSubscriptionForm(values, 'create');

    expect(errors.filterPolicy).toBe('The filter policy must be a JSON object.');
  });

  it('should skip the topic, protocol and endpoint when editing', () => {
    const values = { ...createDefaultValues(), redrivePolicyEnabled: true };

    const errors = validateSubscriptionForm(values, 'edit');

    expect(errors).toEqual({ deadLetterQueueArn: 'Choose a dead-letter queue.' });
  });
});

describe('buildCreateInput', () => {
  it('should send the topic, protocol, endpoint and queue access by default', () => {
    expect(buildCreateInput(sqsValues())).toEqual({
      topicArn: TOPIC_ARN,
      protocol: 'sqs',
      endpoint: QUEUE_ARN,
      allowQueueAccess: true,
    });
  });

  it('should ask to allow the invoke for a Lambda endpoint and not for queue access', () => {
    const values = sqsValues({
      protocol: 'lambda',
      endpoint: 'arn:aws:lambda:us-east-1:000000000000:function:handler',
    });

    expect(buildCreateInput(values)).toEqual({
      topicArn: TOPIC_ARN,
      protocol: 'lambda',
      endpoint: 'arn:aws:lambda:us-east-1:000000000000:function:handler',
      allowFunctionInvoke: true,
    });
  });

  it('should send neither permission flag for other protocols', () => {
    const values = sqsValues({ protocol: 'email', endpoint: 'test@example.com' });

    const input = buildCreateInput(values);

    expect(input).not.toHaveProperty('allowQueueAccess');
    expect(input).not.toHaveProperty('allowFunctionInvoke');
  });

  it('should add raw delivery, the filter policy with its scope and the redrive policy', () => {
    const values = sqsValues({
      rawMessageDelivery: true,
      filterPolicyEnabled: true,
      filterPolicyScope: 'MessageBody',
      filterPolicy: '{"kind":["match"]}',
      redrivePolicyEnabled: true,
      deadLetterQueueArn: DLQ_ARN,
    });

    expect(buildCreateInput(values).attributes).toEqual({
      RawMessageDelivery: 'true',
      FilterPolicyScope: 'MessageBody',
      FilterPolicy: '{"kind":["match"]}',
      RedrivePolicy: JSON.stringify({ deadLetterTargetArn: DLQ_ARN }),
    });
  });

  it('should leave out raw delivery for protocols that do not support it', () => {
    const values = sqsValues({
      protocol: 'lambda',
      endpoint: 'arn:aws:lambda:us-east-1:000000000000:function:handler',
      rawMessageDelivery: true,
    });

    expect(buildCreateInput(values).attributes).toBeUndefined();
  });
});

describe('buildAttributeChanges', () => {
  const subscription = createSubscriptionDetail({
    filterPolicy: '{"kind":["match"]}',
    filterPolicyScope: 'MessageAttributes',
    redrivePolicy: JSON.stringify({ deadLetterTargetArn: DLQ_ARN }),
  });

  it('should return nothing when the form still matches the subscription', () => {
    expect(buildAttributeChanges(valuesFromSubscription(subscription), subscription)).toEqual({});
  });

  it('should ignore formatting differences in the filter policy', () => {
    const values = {
      ...valuesFromSubscription(subscription),
      filterPolicy: '{\n  "kind": [ "match" ]\n}',
    };

    expect(buildAttributeChanges(values, subscription)).toEqual({});
  });

  it('should clear the policies that were turned off', () => {
    const values = {
      ...valuesFromSubscription(subscription),
      filterPolicyEnabled: false,
      redrivePolicyEnabled: false,
    };

    expect(buildAttributeChanges(values, subscription)).toEqual({
      FilterPolicy: '',
      RedrivePolicy: '',
    });
  });

  it('should send the scope alone when only the scope changed', () => {
    const values = { ...valuesFromSubscription(subscription), filterPolicyScope: 'MessageBody' };

    expect(buildAttributeChanges(values as SubscriptionFormValues, subscription)).toEqual({
      FilterPolicyScope: 'MessageBody',
    });
  });
});
