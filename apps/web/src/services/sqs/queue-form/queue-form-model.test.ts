import { describe, expect, it } from 'vitest';

import type { QueueDetail } from '../../../api/types';
import {
  buildBasicPolicy,
  buildQueueAttributes,
  createDefaultValues,
  hasErrors,
  validateQueueForm,
  valuesFromQueue,
  type QueueFormValues,
} from './queue-form-model';

const context = { accountId: '000000000000', region: 'us-east-1' };

function createValues(changes: Partial<QueueFormValues> = {}): QueueFormValues {
  return { ...createDefaultValues(), name: 'orders', ...changes };
}

function createQueue(attributes: Record<string, string>): QueueDetail {
  return {
    name: 'orders',
    url: 'https://sqs.us-east-1.amazonaws.com/000000000000/orders',
    arn: 'arn:aws:sqs:us-east-1:000000000000:orders',
    type: 'Standard',
    createdTimestamp: null,
    lastModifiedTimestamp: null,
    messagesAvailable: 0,
    messagesInFlight: 0,
    messagesDelayed: 0,
    encryption: 'Amazon SQS key (SSE-SQS)',
    contentBasedDeduplication: null,
    attributes,
    tags: {},
  };
}

describe('validateQueueForm', () => {
  it('should accept the default values once a name is entered', () => {
    expect(hasErrors(validateQueueForm(createValues(), 'create'))).toBe(false);
  });

  it('should require a name when creating', () => {
    // Act
    const errors = validateQueueForm(createValues({ name: ' ' }), 'create');

    // Assert
    expect(errors.fields.name).toBe('Queue name is required.');
  });

  it('should reject characters that queue names cannot contain', () => {
    // Act
    const errors = validateQueueForm(createValues({ name: 'my queue!' }), 'create');

    // Assert
    expect(errors.fields.name).toContain('alphanumeric');
  });

  it('should require the .fifo suffix for FIFO queues', () => {
    // Act
    const withoutSuffix = validateQueueForm(createValues({ type: 'FIFO' }), 'create');
    const withSuffix = validateQueueForm(
      createValues({ type: 'FIFO', name: 'orders.fifo' }),
      'create',
    );

    // Assert
    expect(withoutSuffix.fields.name).toContain('.fifo');
    expect(withSuffix.fields.name).toBeUndefined();
  });

  it('should reject configuration values outside the SQS limits', () => {
    // Arrange
    const values = createValues({
      visibilityTimeout: { amount: '13', unit: 'hours' },
      messageRetentionPeriod: { amount: '30', unit: 'seconds' },
      deliveryDelay: { amount: '16', unit: 'minutes' },
      maximumMessageSizeKib: '0',
      receiveMessageWaitTimeSeconds: '21',
    });

    // Act
    const { fields } = validateQueueForm(values, 'create');

    // Assert
    expect(Object.keys(fields).sort()).toEqual([
      'deliveryDelay',
      'maximumMessageSize',
      'messageRetentionPeriod',
      'receiveMessageWaitTime',
      'visibilityTimeout',
    ]);
  });

  it('should require a queue and a valid receive count when the dead-letter queue is on', () => {
    // Act
    const { fields } = validateQueueForm(
      createValues({ deadLetterQueueEnabled: true, maxReceiveCount: '0' }),
      'create',
    );

    // Assert
    expect(fields.deadLetterQueueArn).toBe('Choose a dead-letter queue.');
    expect(fields.maxReceiveCount).toBe('Should be between 1 and 1000.');
  });

  it('should reject an advanced policy that is not a JSON object', () => {
    // Act
    const { fields } = validateQueueForm(
      createValues({ policyMethod: 'advanced', advancedPolicy: '{ nope' }),
      'create',
    );

    // Assert
    expect(fields.advancedPolicy).toBe('The access policy must be a valid JSON object.');
  });

  it('should flag empty and duplicate tag keys by row', () => {
    // Arrange
    const tags = [
      { key: 'team', value: 'a' },
      { key: '', value: 'b' },
      { key: 'team', value: 'c' },
    ];

    // Act
    const errors = validateQueueForm(createValues({ tags }), 'create');

    // Assert
    expect(errors.tagKeys).toEqual({ 1: 'Tag key is required.', 2: 'Tag keys must be unique.' });
  });

  it('should not validate the name when editing', () => {
    expect(validateQueueForm(createValues({ name: '' }), 'edit').fields.name).toBeUndefined();
  });
});

describe('buildBasicPolicy', () => {
  it('should grant the owner full access to the queue ARN', () => {
    // Act
    const policy = buildBasicPolicy(createValues(), context);

    // Assert
    expect(policy).toEqual({
      Version: '2012-10-17',
      Id: '__default_policy_ID',
      Statement: [
        {
          Sid: '__owner_statement',
          Effect: 'Allow',
          Principal: { AWS: '000000000000' },
          Action: ['SQS:*'],
          Resource: 'arn:aws:sqs:us-east-1:000000000000:orders',
        },
      ],
    });
  });

  it('should add a sender statement for the specified principals', () => {
    // Act
    const policy = buildBasicPolicy(
      createValues({ sendAccess: 'specified', sendPrincipals: '111122223333, 444455556666' }),
      context,
    ) as { Statement: Array<{ Sid: string; Principal: unknown; Action: string[] }> };

    // Assert
    expect(policy.Statement[1]).toMatchObject({
      Sid: '__sender_statement',
      Principal: { AWS: ['111122223333', '444455556666'] },
      Action: ['SQS:SendMessage'],
    });
  });
});

describe('buildQueueAttributes', () => {
  it('should convert the defaults to raw SQS attributes in seconds and bytes', () => {
    // Act
    const attributes = buildQueueAttributes(createValues(), 'create', context);

    // Assert
    expect(attributes).toMatchObject({
      VisibilityTimeout: '30',
      MessageRetentionPeriod: '345600',
      DelaySeconds: '0',
      MaximumMessageSize: '1048576',
      ReceiveMessageWaitTimeSeconds: '0',
      SqsManagedSseEnabled: 'true',
    });
    expect(attributes).not.toHaveProperty('FifoQueue');
    expect(attributes).not.toHaveProperty('RedrivePolicy');
    expect(attributes).not.toHaveProperty('RedriveAllowPolicy');
  });

  it('should mark FIFO queues and their deduplication setting', () => {
    // Act
    const attributes = buildQueueAttributes(
      createValues({ type: 'FIFO', name: 'orders.fifo', contentBasedDeduplication: true }),
      'create',
      context,
    );

    // Assert
    expect(attributes).toMatchObject({ FifoQueue: 'true', ContentBasedDeduplication: 'true' });
  });

  it('should send the KMS key instead of the SQS-managed flag for SSE-KMS', () => {
    // Act
    const attributes = buildQueueAttributes(
      createValues({ encryptionKeyType: 'sse-kms', kmsKeyId: 'alias/my-key' }),
      'create',
      context,
    );

    // Assert
    expect(attributes.KmsMasterKeyId).toBe('alias/my-key');
    expect(attributes).not.toHaveProperty('SqsManagedSseEnabled');
  });

  it('should encode the dead-letter queue as a redrive policy', () => {
    // Act
    const attributes = buildQueueAttributes(
      createValues({
        deadLetterQueueEnabled: true,
        deadLetterQueueArn: 'arn:aws:sqs:us-east-1:000000000000:orders-dlq',
        maxReceiveCount: '5',
      }),
      'create',
      context,
    );

    // Assert
    expect(JSON.parse(attributes.RedrivePolicy ?? '')).toEqual({
      deadLetterTargetArn: 'arn:aws:sqs:us-east-1:000000000000:orders-dlq',
      maxReceiveCount: 5,
    });
  });

  it('should clear stored settings that were switched off while editing', () => {
    // Arrange
    const original = {
      RedrivePolicy: '{"deadLetterTargetArn":"arn","maxReceiveCount":3}',
      RedriveAllowPolicy: '{"redrivePermission":"allowAll"}',
      KmsMasterKeyId: 'alias/old',
    };

    // Act
    const attributes = buildQueueAttributes(createValues(), 'edit', context, original);

    // Assert
    expect(attributes).toMatchObject({
      RedrivePolicy: '',
      RedriveAllowPolicy: '',
      KmsMasterKeyId: '',
    });
  });

  it('should not send FifoQueue when editing, because the type cannot change', () => {
    // Act
    const attributes = buildQueueAttributes(
      createValues({ type: 'FIFO', name: 'orders.fifo' }),
      'edit',
      context,
    );

    // Assert
    expect(attributes).not.toHaveProperty('FifoQueue');
  });
});

describe('valuesFromQueue', () => {
  it('should prefill durations in their largest whole unit', () => {
    // Arrange
    const queue = createQueue({
      VisibilityTimeout: '120',
      MessageRetentionPeriod: '345600',
      DelaySeconds: '45',
      MaximumMessageSize: '262144',
      ReceiveMessageWaitTimeSeconds: '5',
      SqsManagedSseEnabled: 'true',
    });

    // Act
    const values = valuesFromQueue(queue, context);

    // Assert
    expect(values.visibilityTimeout).toEqual({ amount: '2', unit: 'minutes' });
    expect(values.messageRetentionPeriod).toEqual({ amount: '4', unit: 'days' });
    expect(values.deliveryDelay).toEqual({ amount: '45', unit: 'seconds' });
    expect(values.maximumMessageSizeKib).toBe('256');
    expect(values.receiveMessageWaitTimeSeconds).toBe('5');
    expect(values.encryptionEnabled).toBe(true);
  });

  it('should prefill the dead-letter queue from the redrive policy', () => {
    // Arrange
    const queue = createQueue({
      RedrivePolicy: JSON.stringify({ deadLetterTargetArn: 'arn:dlq', maxReceiveCount: 7 }),
    });

    // Act
    const values = valuesFromQueue(queue, context);

    // Assert
    expect(values).toMatchObject({
      deadLetterQueueEnabled: true,
      deadLetterQueueArn: 'arn:dlq',
      maxReceiveCount: '7',
    });
  });

  it('should keep the basic method when the stored policy is the generated owner policy', () => {
    // Arrange
    const generated = buildBasicPolicy(createValues(), context);
    const storedBySqs = JSON.stringify(generated).replace(
      '"AWS":"000000000000"',
      '"AWS":"arn:aws:iam::000000000000:root"',
    );

    // Act
    const values = valuesFromQueue(createQueue({ Policy: storedBySqs }), context);

    // Assert
    expect(values.policyMethod).toBe('basic');
  });

  it('should open a custom policy in the advanced editor', () => {
    // Arrange
    const queue = createQueue({ Policy: '{"Version":"2012-10-17","Statement":[]}' });

    // Act
    const values = valuesFromQueue(queue, context);

    // Assert
    expect(values.policyMethod).toBe('advanced');
    expect(JSON.parse(values.advancedPolicy)).toEqual({ Version: '2012-10-17', Statement: [] });
  });
});
