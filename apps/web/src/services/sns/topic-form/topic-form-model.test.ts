import { describe, expect, it } from 'vitest';

import { createTopicDetail } from '../sns-test-data';
import {
  buildBasicPolicy,
  buildCreateAttributes,
  buildDeliveryPolicy,
  buildEditAttributes,
  createDefaultValues,
  DEFAULT_DELIVERY_POLICY_VALUES,
  deliveryPolicyValuesFromJson,
  editDeliveryPolicy,
  fullTopicName,
  hasErrors,
  validateDeliveryPolicy,
  validateTopicForm,
  valuesFromTopic,
  type TopicFormValues,
} from './topic-form-model';

const CONTEXT = { accountId: '000000000000', region: 'us-east-1' };

function standardValues(changes: Partial<TopicFormValues> = {}): TopicFormValues {
  return { ...createDefaultValues(), type: 'Standard', name: 'alerts', ...changes };
}

function fifoValues(changes: Partial<TopicFormValues> = {}): TopicFormValues {
  return { ...createDefaultValues(), type: 'FIFO', name: 'orders', ...changes };
}

interface PolicyDocument {
  Statement: { Sid: string; Resource: string; Principal: { AWS: unknown }; Action: unknown }[];
}

describe('fullTopicName', () => {
  it('should append the .fifo suffix to a FIFO name that lacks it', () => {
    expect(fullTopicName({ type: 'FIFO', name: ' orders ' })).toBe('orders.fifo');
  });

  it('should not double the suffix when the user typed it', () => {
    expect(fullTopicName({ type: 'FIFO', name: 'orders.fifo' })).toBe('orders.fifo');
  });

  it('should leave Standard names and empty FIFO names unchanged', () => {
    expect(fullTopicName({ type: 'Standard', name: 'alerts' })).toBe('alerts');
    expect(fullTopicName({ type: 'FIFO', name: '' })).toBe('');
  });
});

describe('buildBasicPolicy', () => {
  it('should generate the console default statement for the topic owner', () => {
    // Act
    const policy = buildBasicPolicy(standardValues(), CONTEXT);

    // Assert
    expect(policy).toEqual({
      Version: '2008-10-17',
      Id: '__default_policy_ID',
      Statement: [
        {
          Sid: '__default_statement_ID',
          Effect: 'Allow',
          Principal: { AWS: '*' },
          Action: [
            'SNS:Publish',
            'SNS:RemovePermission',
            'SNS:SetTopicAttributes',
            'SNS:DeleteTopic',
            'SNS:ListSubscriptionsByTopic',
            'SNS:GetTopicAttributes',
            'SNS:AddPermission',
            'SNS:Subscribe',
          ],
          Resource: 'arn:aws:sns:us-east-1:000000000000:alerts',
          Condition: { StringEquals: { 'AWS:SourceAccount': '000000000000' } },
        },
      ],
    });
  });

  it('should end the Standard ARN with a colon and leave the FIFO Resource empty without a name', () => {
    // Act
    const standardPolicy = buildBasicPolicy(
      standardValues({ name: '' }),
      CONTEXT,
    ) as PolicyDocument;
    const fifoPolicy = buildBasicPolicy(fifoValues({ name: '' }), CONTEXT) as PolicyDocument;

    // Assert
    expect(standardPolicy.Statement[0]?.Resource).toBe('arn:aws:sns:us-east-1:000000000000:');
    expect(fifoPolicy.Statement[0]?.Resource).toBe('');
  });

  it('should use the full FIFO name in the Resource', () => {
    const policy = buildBasicPolicy(fifoValues(), CONTEXT) as PolicyDocument;

    expect(policy.Statement[0]?.Resource).toBe('arn:aws:sns:us-east-1:000000000000:orders.fifo');
  });

  it('should add publish and subscribe statements for everyone and the specified accounts', () => {
    // Arrange
    const values = standardValues({
      publishers: 'everyone',
      subscribers: 'specified',
      subscriberAccounts: '111122223333, 444455556666',
    });

    // Act
    const policy = buildBasicPolicy(values, CONTEXT) as PolicyDocument;

    // Assert
    expect(policy.Statement.slice(1)).toEqual([
      expect.objectContaining({
        Sid: '__console_pub_0',
        Principal: { AWS: '*' },
        Action: 'SNS:Publish',
      }),
      expect.objectContaining({
        Sid: '__console_sub_0',
        Principal: { AWS: ['111122223333', '444455556666'] },
        Action: 'SNS:Subscribe',
      }),
    ]);
  });
});

describe('buildDeliveryPolicy', () => {
  it('should match the console default JSON', () => {
    expect(buildDeliveryPolicy(DEFAULT_DELIVERY_POLICY_VALUES)).toEqual({
      http: {
        defaultHealthyRetryPolicy: {
          numRetries: 3,
          numNoDelayRetries: 0,
          minDelayTarget: 20,
          maxDelayTarget: 20,
          numMinDelayRetries: 0,
          numMaxDelayRetries: 0,
          backoffFunction: 'linear',
        },
        disableSubscriptionOverrides: false,
        defaultRequestPolicy: { headerContentType: 'text/plain; charset=UTF-8' },
      },
    });
  });

  it('should add a throttle policy when a maximum receive rate is set', () => {
    const policy = buildDeliveryPolicy({
      ...DEFAULT_DELIVERY_POLICY_VALUES,
      maxReceivesPerSecond: '5',
    });

    expect(policy).toMatchObject({ http: { defaultThrottlePolicy: { maxReceivesPerSecond: 5 } } });
  });

  it('should read a stored policy and fall back to defaults for missing fields', () => {
    // Arrange
    const stored = JSON.stringify({
      http: { defaultHealthyRetryPolicy: { numRetries: 7, backoffFunction: 'exponential' } },
    });

    // Act
    const values = deliveryPolicyValuesFromJson(stored);

    // Assert
    expect(values).toEqual({
      ...DEFAULT_DELIVERY_POLICY_VALUES,
      numRetries: '7',
      backoffFunction: 'exponential',
    });
  });
});

describe('editDeliveryPolicy', () => {
  const storedPolicy = {
    http: {
      defaultHealthyRetryPolicy: { numRetries: 7, minDelayTarget: 1 },
      defaultSicklyRetryPolicy: { numRetries: 2 },
      defaultThrottlePolicy: { maxReceivesPerSecond: 5 },
    },
    sns: { note: 'from the CLI' },
  };
  const stored = JSON.stringify(storedPolicy);
  const values = deliveryPolicyValuesFromJson(stored);

  it('should put only the changed fields into the stored policy and keep the rest', () => {
    // Act
    const policy = editDeliveryPolicy(stored, {
      ...values,
      numRetries: '9',
      disableSubscriptionOverrides: true,
    });

    // Assert
    expect(policy).toEqual({
      ...storedPolicy,
      http: {
        ...storedPolicy.http,
        defaultHealthyRetryPolicy: { numRetries: 9, minDelayTarget: 1 },
        disableSubscriptionOverrides: true,
      },
    });
  });

  it('should leave the receive rate out of the JSON when it was emptied', () => {
    const policy = editDeliveryPolicy(stored, { ...values, maxReceivesPerSecond: '' });

    expect(JSON.parse(JSON.stringify(policy))).toEqual({
      ...storedPolicy,
      http: { ...storedPolicy.http, defaultThrottlePolicy: {} },
    });
  });

  it('should build a whole policy when none is stored', () => {
    expect(editDeliveryPolicy(null, DEFAULT_DELIVERY_POLICY_VALUES)).toEqual(
      buildDeliveryPolicy(DEFAULT_DELIVERY_POLICY_VALUES),
    );
  });
});

describe('validateDeliveryPolicy', () => {
  it('should accept the default values', () => {
    expect(validateDeliveryPolicy(DEFAULT_DELIVERY_POLICY_VALUES)).toEqual({});
  });

  it('should reject a retry count above 100 and a delay outside 1 to 3600 seconds', () => {
    // Act
    const errors = validateDeliveryPolicy({
      ...DEFAULT_DELIVERY_POLICY_VALUES,
      numRetries: '101',
      minDelayTarget: '0',
    });

    // Assert
    expect(errors.numRetries).toBe('Should be between 0 and 100.');
    expect(errors.minDelayTarget).toBe('Should be between 1 and 3600 seconds.');
  });

  it('should reject a minimum delay above the maximum delay', () => {
    const errors = validateDeliveryPolicy({
      ...DEFAULT_DELIVERY_POLICY_VALUES,
      minDelayTarget: '30',
      maxDelayTarget: '20',
    });

    expect(errors.maxDelayTarget).toMatch(/at least the minimum delay/);
  });

  it('should reject retry phases that add up to more than the number of retries', () => {
    const errors = validateDeliveryPolicy({
      ...DEFAULT_DELIVERY_POLICY_VALUES,
      numRetries: '2',
      numNoDelayRetries: '2',
      numMinDelayRetries: '1',
    });

    expect(errors.numRetries).toMatch(/cannot exceed the number of retries/);
  });
});

describe('validateTopicForm', () => {
  it('should require a name on create', () => {
    const errors = validateTopicForm(standardValues({ name: '  ' }), 'create');

    expect(errors.fields.name).toBe('Topic name is required.');
    expect(hasErrors(errors)).toBe(true);
  });

  it('should reject characters outside letters, digits, hyphens and underscores', () => {
    const errors = validateTopicForm(fifoValues({ name: 'my topic' }), 'create');

    expect(errors.fields.name).toMatch(/only alphanumeric characters/);
  });

  it('should reject a message size above 1024 KiB', () => {
    const errors = validateTopicForm(standardValues({ maximumMessageSizeKib: '2048' }), 'create');

    expect(errors.fields.maximumMessageSize).toBe('Should be between 1 KiB and 1024 KiB.');
  });

  it('should reject account IDs that are not 12 digits', () => {
    const values = standardValues({ publishers: 'specified', publisherAccounts: '1234' });

    const errors = validateTopicForm(values, 'create');

    expect(errors.fields.publisherAccounts).toBe('"1234" is not a 12-digit AWS account ID.');
  });

  it('should reject an advanced policy that is not a JSON object', () => {
    const values = standardValues({ policyMethod: 'advanced', advancedPolicy: '[1, 2]' });

    const errors = validateTopicForm(values, 'create');

    expect(errors.fields.advancedPolicy).toMatch(/valid JSON object/);
  });
});

describe('buildCreateAttributes', () => {
  it('should send the FIFO settings and nothing for untouched defaults', () => {
    const attributes = buildCreateAttributes(fifoValues(), CONTEXT);

    expect(attributes).toEqual({
      FifoTopic: 'true',
      FifoThroughputScope: 'MessageGroup',
      ContentBasedDeduplication: 'false',
    });
  });

  it('should convert the chosen settings of a Standard topic to SNS attributes', () => {
    // Arrange
    const values = standardValues({
      displayName: ' Alerts ',
      maximumMessageSizeKib: '512',
      encryptionEnabled: true,
      tracing: 'Active',
      useDefaultDeliveryPolicy: false,
      deliveryPolicy: { ...DEFAULT_DELIVERY_POLICY_VALUES, numRetries: '5' },
      publishers: 'everyone',
    });

    // Act
    const attributes = buildCreateAttributes(values, CONTEXT);

    // Assert
    expect(attributes).toMatchObject({
      DisplayName: 'Alerts',
      MaximumMessageSize: '524288',
      KmsMasterKeyId: 'alias/aws/sns',
      TracingConfig: 'Active',
    });
    expect(JSON.parse(attributes.DeliveryPolicy ?? '')).toMatchObject({
      http: { defaultHealthyRetryPolicy: { numRetries: 5 } },
    });
    expect(JSON.parse(attributes.Policy ?? '').Statement).toHaveLength(2);
  });

  it('should send the advanced policy as compact JSON', () => {
    const values = standardValues({ policyMethod: 'advanced', advancedPolicy: '{\n  "a": 1\n}' });

    expect(buildCreateAttributes(values, CONTEXT).Policy).toBe('{"a":1}');
  });
});

describe('buildEditAttributes', () => {
  it('should return nothing when the prefilled values are submitted unchanged', () => {
    // Arrange
    const topic = createTopicDetail({
      kmsMasterKeyId: 'alias/aws/sns',
      deliveryPolicy: JSON.stringify({ http: { defaultHealthyRetryPolicy: { numRetries: 4 } } }),
    });
    const initialValues = valuesFromTopic(topic);

    // Act
    const attributes = buildEditAttributes(initialValues, { ...initialValues }, CONTEXT);

    // Assert
    expect(attributes).toEqual({});
  });

  it('should send only the attributes that changed', () => {
    // Arrange
    const initialValues = valuesFromTopic(createTopicDetail({ kmsMasterKeyId: 'alias/aws/sns' }));
    const values = { ...initialValues, displayName: 'Orders', encryptionEnabled: false };

    // Act
    const attributes = buildEditAttributes(initialValues, values, CONTEXT);

    // Assert
    expect(attributes).toEqual({ DisplayName: 'Orders', KmsMasterKeyId: '' });
  });

  it('should clear a stored delivery policy when the default is chosen again', () => {
    // Arrange
    const topic = createTopicDetail({
      deliveryPolicy: JSON.stringify({ http: { defaultHealthyRetryPolicy: { numRetries: 4 } } }),
    });
    const initialValues = valuesFromTopic(topic);

    // Act
    const attributes = buildEditAttributes(
      initialValues,
      { ...initialValues, useDefaultDeliveryPolicy: true },
      CONTEXT,
    );

    // Assert
    expect(attributes).toEqual({ DeliveryPolicy: '' });
  });

  it('should not send a policy whose JSON only changed in formatting', () => {
    // Arrange
    const initialValues = valuesFromTopic(createTopicDetail());
    const reformatted = JSON.stringify(JSON.parse(initialValues.advancedPolicy));

    // Act
    const attributes = buildEditAttributes(
      initialValues,
      { ...initialValues, advancedPolicy: reformatted },
      CONTEXT,
    );

    // Assert
    expect(attributes).toEqual({});
  });

  it('should send the deduplication setting only for FIFO topics', () => {
    // Arrange
    const initialValues = valuesFromTopic(createTopicDetail({ name: 'orders.fifo', type: 'FIFO' }));

    // Act
    const attributes = buildEditAttributes(
      initialValues,
      { ...initialValues, contentBasedDeduplication: true },
      CONTEXT,
    );

    // Assert
    expect(attributes).toEqual({ ContentBasedDeduplication: 'true' });
  });
});
