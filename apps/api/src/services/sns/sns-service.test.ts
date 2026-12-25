import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import {
  CreateTopicCommand,
  GetSubscriptionAttributesCommand,
  GetTopicAttributesCommand,
  ListSubscriptionsCommand,
  ListTagsForResourceCommand,
  ListTopicsCommand,
  PublishCommand,
  SetSubscriptionAttributesCommand,
  SetTopicAttributesCommand,
  SNSClient,
  SubscribeCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-sns';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSnsService,
  functionInvokeStatementId,
  subscriptionIdFromArn,
  toMessageAttributes,
  toSubscriptionDetail,
  toSubscriptionSummary,
  toTopicDetail,
  toTopicSummary,
  topicNameFromArn,
} from './sns-service.js';

const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:orders';
const FIFO_TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:payments.fifo';
const SUBSCRIPTION_ARN = `${TOPIC_ARN}:b3fcfefc-84e9-4ff8-a2a5-e5d22df41c35`;
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders-queue';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';

const QUEUE_URL = 'https://127.0.0.1:9297/000000000000/orders-queue';

const snsMock = mockClient(SNSClient);
const sqsMock = mockClient(SQSClient);
const lambdaMock = mockClient(LambdaClient);
const service = createSnsService(
  () => new SNSClient({ region: 'us-east-1' }),
  () => new SQSClient({ region: 'us-east-1' }),
  () => new LambdaClient({ region: 'us-east-1' }),
);

describe('topic ARN parsing', () => {
  it('should take the topic name from the last ARN segment', () => {
    expect(topicNameFromArn(FIFO_TOPIC_ARN)).toBe('payments.fifo');
  });

  it('should derive a FIFO type from the .fifo suffix without any attributes', () => {
    expect(toTopicSummary(FIFO_TOPIC_ARN)).toEqual({
      name: 'payments.fifo',
      arn: FIFO_TOPIC_ARN,
      type: 'FIFO',
    });
  });

  it('should derive a Standard type for names without the suffix', () => {
    expect(toTopicSummary(TOPIC_ARN).type).toBe('Standard');
  });
});

describe('toTopicDetail', () => {
  it('should map the string attributes of a Standard topic and default the missing ones', () => {
    // Arrange
    const attributes = {
      Owner: '000000000000',
      DisplayName: '',
      SubscriptionsConfirmed: '2',
      SubscriptionsPending: '1',
      Policy: '{"Version":"2008-10-17"}',
      TracingConfig: 'Active',
    };

    // Act
    const topic = toTopicDetail(TOPIC_ARN, attributes, { team: 'checkout' });

    // Assert
    expect(topic).toEqual({
      name: 'orders',
      arn: TOPIC_ARN,
      type: 'Standard',
      displayName: '',
      owner: '000000000000',
      subscriptionsConfirmed: 2,
      subscriptionsPending: 1,
      contentBasedDeduplication: null,
      fifoThroughputScope: null,
      maximumMessageSize: 262144,
      kmsMasterKeyId: null,
      tracingConfig: 'Active',
      policy: '{"Version":"2008-10-17"}',
      deliveryPolicy: null,
      effectiveDeliveryPolicy: null,
      deliveryLogging: [],
      archiveRetentionDays: null,
      archiveBeginsAt: null,
      tags: { team: 'checkout' },
    });
  });

  it('should read the FIFO settings and the configured message size', () => {
    const topic = toTopicDetail(
      FIFO_TOPIC_ARN,
      {
        FifoTopic: 'true',
        ContentBasedDeduplication: 'true',
        FifoThroughputScope: 'MessageGroup',
        MaximumMessageSize: '1048576',
        KmsMasterKeyId: 'alias/aws/sns',
      },
      {},
    );

    expect(topic).toMatchObject({
      type: 'FIFO',
      contentBasedDeduplication: true,
      fifoThroughputScope: 'MessageGroup',
      maximumMessageSize: 1048576,
      kmsMasterKeyId: 'alias/aws/sns',
    });
  });

  it.each([
    ['{"MessageRetentionPeriod":"30"}', 30],
    ['{"MessageRetentionPeriod":7}', 7],
    ['{}', null],
    ['not json', null],
  ])('should read the retention of the archive policy %s as %s', (ArchivePolicy, expected) => {
    expect(toTopicDetail(FIFO_TOPIC_ARN, { ArchivePolicy }, {}).archiveRetentionDays).toBe(
      expected,
    );
  });
});

describe('subscription mapping', () => {
  it('should take the subscription id from the last ARN segment', () => {
    expect(subscriptionIdFromArn(SUBSCRIPTION_ARN)).toBe('b3fcfefc-84e9-4ff8-a2a5-e5d22df41c35');
  });

  it('should list a confirmed subscription with its ARN and id', () => {
    const summary = toSubscriptionSummary({
      SubscriptionArn: SUBSCRIPTION_ARN,
      Owner: '000000000000',
      Protocol: 'sqs',
      Endpoint: QUEUE_ARN,
      TopicArn: TOPIC_ARN,
    });

    expect(summary).toEqual({
      arn: SUBSCRIPTION_ARN,
      id: 'b3fcfefc-84e9-4ff8-a2a5-e5d22df41c35',
      topicArn: TOPIC_ARN,
      protocol: 'sqs',
      endpoint: QUEUE_ARN,
      status: 'Confirmed',
      owner: '000000000000',
    });
  });

  it('should list a subscription waiting for confirmation without an ARN', () => {
    const summary = toSubscriptionSummary({
      SubscriptionArn: 'PendingConfirmation',
      Protocol: 'email',
      Endpoint: 'test@example.com',
      TopicArn: TOPIC_ARN,
    });

    expect(summary).toMatchObject({ arn: null, id: null, status: 'Pending confirmation' });
  });

  it('should map the detail attributes and default the filter scope to message attributes', () => {
    const detail = toSubscriptionDetail(SUBSCRIPTION_ARN, {
      TopicArn: TOPIC_ARN,
      Protocol: 'sqs',
      Endpoint: QUEUE_ARN,
      PendingConfirmation: 'false',
      RawMessageDelivery: 'true',
      FilterPolicy: '{"kind":["match"]}',
      SubscriptionPrincipal: 'arn:aws:iam::000000000000:user/emulator',
    });

    expect(detail).toMatchObject({
      status: 'Confirmed',
      rawMessageDelivery: true,
      filterPolicy: '{"kind":["match"]}',
      filterPolicyScope: 'MessageAttributes',
      redrivePolicy: null,
      subscriptionPrincipal: 'arn:aws:iam::000000000000:user/emulator',
    });
  });

  it('should report a pending subscription from its PendingConfirmation attribute', () => {
    const detail = toSubscriptionDetail(SUBSCRIPTION_ARN, { PendingConfirmation: 'true' });

    expect(detail.status).toBe('Pending confirmation');
    expect(detail.filterPolicyScope).toBeNull();
  });
});

describe('toMessageAttributes', () => {
  it('should send text types as string values and Binary as decoded bytes', () => {
    // Act
    const attributes = toMessageAttributes([
      { name: 'kind', type: 'String', value: 'match' },
      { name: 'count', type: 'Number', value: '3' },
      { name: 'list', type: 'String.Array', value: '["a","b"]' },
      { name: 'blob', type: 'Binary', value: 'aGk=' },
    ]);

    // Assert
    expect(attributes).toEqual({
      kind: { DataType: 'String', StringValue: 'match' },
      count: { DataType: 'Number', StringValue: '3' },
      list: { DataType: 'String.Array', StringValue: '["a","b"]' },
      blob: { DataType: 'Binary', BinaryValue: Buffer.from('hi') },
    });
  });
});

describe('functionInvokeStatementId', () => {
  it('should name the statement after the topic', () => {
    // Act
    const statementId = functionInvokeStatementId(TOPIC_ARN);

    // Assert
    expect(statementId).toBe('playground-sns-orders');
  });

  it('should shorten the ID of a long topic name to a valid one that stays the same', () => {
    // Arrange
    const longTopicArn = `arn:aws:sns:us-east-1:000000000000:${'t'.repeat(256)}`;

    // Act
    const first = functionInvokeStatementId(longTopicArn);
    const second = functionInvokeStatementId(longTopicArn);

    // Assert
    expect(first).toMatch(/^playground-sns-t+_[0-9a-f]{8}$/);
    expect(first).toHaveLength(100);
    expect(first).toBe(second);
    expect(functionInvokeStatementId(`${longTopicArn}2`)).not.toBe(first);
  });
});

describe('SNS service', () => {
  beforeEach(() => {
    snsMock.reset();
    lambdaMock.reset();
  });

  it('should list topics from every page without fetching their attributes', async () => {
    // Arrange
    snsMock
      .on(ListTopicsCommand)
      .resolvesOnce({ Topics: [{ TopicArn: TOPIC_ARN }], NextToken: 'next' })
      .resolvesOnce({ Topics: [{ TopicArn: FIFO_TOPIC_ARN }] });

    // Act
    const topics = await service.listTopics();

    // Assert
    expect(topics.map((topic) => topic.type)).toEqual(['Standard', 'FIFO']);
    expect(snsMock.commandCalls(GetTopicAttributesCommand)).toHaveLength(0);
  });

  it('should set each topic attribute in its own call, in order', async () => {
    // Arrange
    snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: {} });
    snsMock.on(SetTopicAttributesCommand).resolves({});

    // Act
    await service.updateTopic(TOPIC_ARN, {
      attributes: { DisplayName: 'Orders', TracingConfig: 'Active' },
    });

    // Assert
    const calls = snsMock.commandCalls(SetTopicAttributesCommand).map((call) => call.args[0].input);
    expect(calls).toEqual([
      { TopicArn: TOPIC_ARN, AttributeName: 'DisplayName', AttributeValue: 'Orders' },
      { TopicArn: TOPIC_ARN, AttributeName: 'TracingConfig', AttributeValue: 'Active' },
    ]);
  });

  it('should stop at the first failing attribute', async () => {
    // Arrange
    snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: {} });
    snsMock.on(SetTopicAttributesCommand).rejectsOnce(new Error('Invalid parameter')).resolves({});

    // Act
    const update = service.updateTopic(TOPIC_ARN, {
      attributes: { Policy: '{}', DisplayName: 'x' },
    });

    // Assert
    await expect(update).rejects.toThrow('Invalid parameter');
    expect(snsMock.commandCalls(SetTopicAttributesCommand)).toHaveLength(1);
  });

  describe('when an attribute or the tags are refused', () => {
    it('should set the finished attributes back, and tell what SNS refused', async () => {
      // Arrange
      snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: { DisplayName: 'Old' } });
      snsMock.on(SetTopicAttributesCommand).resolves({});
      snsMock
        .on(SetTopicAttributesCommand, { AttributeName: 'KmsMasterKeyId' })
        .rejects(new Error('Invalid key'));

      // Act
      const update = service.updateTopic(TOPIC_ARN, {
        attributes: { DisplayName: 'New', TracingConfig: 'Active', KmsMasterKeyId: 'nope' },
      });

      // Assert
      await expect(update).rejects.toThrow(/^Invalid key$/);
      const undone = snsMock.commandCalls(SetTopicAttributesCommand).slice(3);
      expect(undone.map((call) => call.args[0].input)).toEqual([
        { TopicArn: TOPIC_ARN, AttributeName: 'TracingConfig', AttributeValue: 'PassThrough' },
        { TopicArn: TOPIC_ARN, AttributeName: 'DisplayName', AttributeValue: 'Old' },
      ]);
    });

    it('should take the attributes and the removed tags back when a tag is refused', async () => {
      // Arrange
      snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: { DisplayName: 'Old' } });
      snsMock.on(SetTopicAttributesCommand).resolves({});
      snsMock.on(ListTagsForResourceCommand).resolves({ Tags: [{ Key: 'env', Value: 'dev' }] });
      snsMock.on(UntagResourceCommand).resolves({});
      snsMock.on(TagResourceCommand).rejectsOnce(new Error('Too many tags')).resolves({});

      // Act
      const update = service.updateTopic(TOPIC_ARN, {
        attributes: { DisplayName: 'New' },
        tags: { team: 'a' },
      });

      // Assert
      await expect(update).rejects.toThrow(/^Too many tags$/);
      expect(snsMock.commandCalls(TagResourceCommand)[1]?.args[0].input.Tags).toEqual([
        { Key: 'env', Value: 'dev' },
      ]);
      expect(snsMock.commandCalls(SetTopicAttributesCommand)[1]?.args[0].input).toMatchObject({
        AttributeName: 'DisplayName',
        AttributeValue: 'Old',
      });
    });

    it('should say that other settings stayed when they cannot be taken back', async () => {
      // Arrange
      snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: {} });
      snsMock
        .on(SetTopicAttributesCommand)
        .resolvesOnce({})
        .rejectsOnce(new Error('Invalid key'))
        .rejects(new Error('Gone'));

      // Act
      const update = service.updateTopic(TOPIC_ARN, {
        attributes: { DisplayName: 'New', KmsMasterKeyId: 'nope' },
      });

      // Assert
      await expect(update).rejects.toThrow(
        'Invalid key. Other settings of the topic were saved before that.',
      );
    });
  });

  describe('when a policy changed since the page was opened', () => {
    it.each([
      ['Policy', { policy: '{"Id":"old"}' }],
      ['DeliveryPolicy', { deliveryPolicy: null }],
    ])('should refuse a new %s and store nothing', async (name, loaded) => {
      // Arrange
      snsMock.on(GetTopicAttributesCommand).resolves({
        Attributes: { Policy: '{"Id":"new"}', DeliveryPolicy: '{"http":{}}' },
      });

      // Act
      const update = service.updateTopic(TOPIC_ARN, {
        attributes: { DisplayName: 'New', [name]: '{}' },
        loaded,
      });

      // Assert
      await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(snsMock.commandCalls(SetTopicAttributesCommand)).toHaveLength(0);
    });

    it('should save the other attributes, which do not touch the policy', async () => {
      // Arrange
      snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: { Policy: '{"Id":"new"}' } });
      snsMock.on(SetTopicAttributesCommand).resolves({});

      // Act
      await service.updateTopic(TOPIC_ARN, {
        attributes: { DisplayName: 'New' },
        loaded: { policy: '{"Id":"old"}' },
      });

      // Assert
      expect(snsMock.commandCalls(SetTopicAttributesCommand)).toHaveLength(1);
    });

    it('should refuse a new filter policy of a subscription', async () => {
      // Arrange
      snsMock
        .on(GetSubscriptionAttributesCommand)
        .resolves({ Attributes: { FilterPolicy: '{"kind":["new"]}' } });

      // Act
      const update = service.updateSubscription(SUBSCRIPTION_ARN, {
        attributes: { FilterPolicy: '{"kind":["typed"]}' },
        loaded: { filterPolicy: '{"kind":["old"]}' },
      });

      // Assert
      await expect(update).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(snsMock.commandCalls(SetSubscriptionAttributesCommand)).toHaveLength(0);
    });
  });

  it('should set each subscription attribute in its own call', async () => {
    snsMock.on(GetSubscriptionAttributesCommand).resolves({ Attributes: {} });
    snsMock.on(SetSubscriptionAttributesCommand).resolves({});

    await service.updateSubscription(SUBSCRIPTION_ARN, {
      attributes: { FilterPolicyScope: 'MessageBody', FilterPolicy: '{}' },
    });

    const names = snsMock
      .commandCalls(SetSubscriptionAttributesCommand)
      .map((call) => call.args[0].input.AttributeName);
    expect(names).toEqual(['FilterPolicyScope', 'FilterPolicy']);
  });

  it('should set the scope last when the new filter policy is for message attributes', async () => {
    // Arrange: a nested policy, which the scope MessageAttributes refuses
    snsMock.on(GetSubscriptionAttributesCommand).resolves({
      Attributes: { FilterPolicy: '{"a":{"b":["c"]}}', FilterPolicyScope: 'MessageBody' },
    });
    snsMock.on(SetSubscriptionAttributesCommand).resolves({});

    // Act
    await service.updateSubscription(SUBSCRIPTION_ARN, {
      attributes: { FilterPolicyScope: 'MessageAttributes', FilterPolicy: '{"a":["b"]}' },
    });

    // Assert
    const names = snsMock
      .commandCalls(SetSubscriptionAttributesCommand)
      .map((call) => call.args[0].input.AttributeName);
    expect(names).toEqual(['FilterPolicy', 'FilterPolicyScope']);
  });

  it('should send no value to remove the dead-letter queue, as SNS refuses an empty one', async () => {
    // Arrange
    snsMock.on(GetSubscriptionAttributesCommand).resolves({ Attributes: {} });
    snsMock.on(SetSubscriptionAttributesCommand).resolves({});

    // Act
    await service.updateSubscription(SUBSCRIPTION_ARN, { attributes: { RedrivePolicy: '' } });

    // Assert
    const { input } = snsMock.commandCalls(SetSubscriptionAttributesCommand)[0]?.args[0] ?? {};
    expect(input).toEqual({
      SubscriptionArn: SUBSCRIPTION_ARN,
      AttributeName: 'RedrivePolicy',
      AttributeValue: undefined,
    });
  });

  it('should keep a tag that was added since the page was opened', async () => {
    // Arrange
    snsMock.on(ListTagsForResourceCommand).resolves({
      Tags: [
        { Key: 'team', Value: 'a' },
        { Key: 'added', Value: 'elsewhere' },
      ],
    });
    snsMock.on(UntagResourceCommand).resolves({});

    // Act
    await service.setTopicTags(TOPIC_ARN, {}, { team: 'a' });

    // Assert
    expect(snsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual(['team']);
  });

  it('should untag removed keys and tag only changed ones when replacing tags', async () => {
    // Arrange
    snsMock.on(ListTagsForResourceCommand).resolves({
      Tags: [
        { Key: 'team', Value: 'checkout' },
        { Key: 'env', Value: 'dev' },
      ],
    });
    snsMock.on(UntagResourceCommand).resolves({});
    snsMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTopicTags(TOPIC_ARN, { team: 'checkout', owner: 'platform' });

    // Assert
    expect(snsMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual(['env']);
    expect(snsMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual([
      { Key: 'owner', Value: 'platform' },
    ]);
  });

  it('should make no tag calls when the tags did not change', async () => {
    snsMock.on(ListTagsForResourceCommand).resolves({ Tags: [{ Key: 'team', Value: 'a' }] });

    await service.setTopicTags(TOPIC_ARN, { team: 'a' });

    expect(snsMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(snsMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });

  it('should refuse to create a topic whose name is already used', async () => {
    // Arrange
    snsMock.on(ListTopicsCommand).resolves({ Topics: [{ TopicArn: TOPIC_ARN }] });

    // Act
    const creation = service.createTopic({ name: 'orders' });

    // Assert
    await expect(creation).rejects.toMatchObject({
      name: 'ResourceAlreadyExistsException',
      $metadata: { httpStatusCode: 409 },
    });
    expect(snsMock.commandCalls(CreateTopicCommand)).toHaveLength(0);
  });

  it('should create a topic with its attributes and tags as a tag list', async () => {
    snsMock.on(ListTopicsCommand).resolves({ Topics: [] });
    snsMock.on(CreateTopicCommand).resolves({ TopicArn: FIFO_TOPIC_ARN });

    const arn = await service.createTopic({
      name: 'payments.fifo',
      attributes: { FifoTopic: 'true' },
      tags: { team: 'payments' },
    });

    expect(arn).toBe(FIFO_TOPIC_ARN);
    expect(snsMock.commandCalls(CreateTopicCommand)[0]?.args[0].input).toEqual({
      Name: 'payments.fifo',
      Attributes: { FifoTopic: 'true' },
      Tags: [{ Key: 'team', Value: 'payments' }],
    });
  });

  it('should publish with mapped attributes and return the FIFO sequence number', async () => {
    // Arrange
    snsMock.on(PublishCommand).resolves({ MessageId: 'message-1', SequenceNumber: '1' });

    // Act
    const published = await service.publish(FIFO_TOPIC_ARN, {
      message: 'hello',
      subject: '',
      messageGroupId: 'group-1',
      messageDeduplicationId: 'dedup-1',
      attributes: [{ name: 'kind', type: 'String', value: 'match' }],
    });

    // Assert
    expect(published).toEqual({ messageId: 'message-1', sequenceNumber: '1' });
    expect(snsMock.commandCalls(PublishCommand)[0]?.args[0].input).toEqual({
      TopicArn: FIFO_TOPIC_ARN,
      Subject: undefined,
      Message: 'hello',
      MessageStructure: undefined,
      MessageGroupId: 'group-1',
      MessageDeduplicationId: 'dedup-1',
      MessageAttributes: { kind: { DataType: 'String', StringValue: 'match' } },
    });
  });

  it('should ask for the subscription ARN so pending subscriptions get one', async () => {
    snsMock.on(SubscribeCommand).resolves({ SubscriptionArn: SUBSCRIPTION_ARN });

    await service.createSubscription({
      topicArn: TOPIC_ARN,
      protocol: 'email',
      endpoint: 'test@example.com',
    });

    expect(snsMock.commandCalls(SubscribeCommand)[0]?.args[0].input.ReturnSubscriptionArn).toBe(
      true,
    );
  });

  it('should let the topic send to the queue before subscribing it when asked', async () => {
    // Arrange
    sqsMock.reset();
    snsMock.on(SubscribeCommand).resolves({ SubscriptionArn: SUBSCRIPTION_ARN });
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: QUEUE_URL });
    sqsMock.on(GetQueueAttributesCommand).resolves({
      Attributes: {
        Policy: JSON.stringify({ Version: '2012-10-17', Statement: [{ Sid: 'Owner' }] }),
      },
    });
    sqsMock.on(SetQueueAttributesCommand).resolves({});

    // Act
    await service.createSubscription({
      topicArn: TOPIC_ARN,
      protocol: 'sqs',
      endpoint: QUEUE_ARN,
      allowQueueAccess: true,
    });

    // Assert
    expect(sqsMock.commandCalls(GetQueueUrlCommand)[0]?.args[0].input).toEqual({
      QueueName: 'orders-queue',
      QueueOwnerAWSAccountId: '000000000000',
    });
    const policy =
      sqsMock.commandCalls(SetQueueAttributesCommand)[0]?.args[0].input.Attributes?.Policy;
    expect(JSON.parse(policy ?? '').Statement).toEqual([
      { Sid: 'Owner' },
      {
        Sid: `topic-subscription-${TOPIC_ARN}`,
        Effect: 'Allow',
        Principal: { Service: 'sns.amazonaws.com' },
        Action: 'sqs:SendMessage',
        Resource: QUEUE_ARN,
        Condition: { ArnEquals: { 'aws:SourceArn': TOPIC_ARN } },
      },
    ]);
    expect(snsMock.commandCalls(SubscribeCommand)).toHaveLength(1);
  });

  it('should leave the queue policy alone unless asked', async () => {
    // Arrange
    sqsMock.reset();
    snsMock.on(SubscribeCommand).resolves({ SubscriptionArn: SUBSCRIPTION_ARN });

    // Act
    await service.createSubscription({ topicArn: TOPIC_ARN, protocol: 'sqs', endpoint: QUEUE_ARN });

    // Assert
    expect(sqsMock.calls()).toHaveLength(0);
  });

  it('should let the topic invoke the function before subscribing it when asked', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});
    snsMock.on(SubscribeCommand).resolves({ SubscriptionArn: SUBSCRIPTION_ARN });

    // Act
    const subscriptionArn = await service.createSubscription({
      topicArn: TOPIC_ARN,
      protocol: 'lambda',
      endpoint: FUNCTION_ARN,
      allowFunctionInvoke: true,
    });

    // Assert
    expect(subscriptionArn).toBe(SUBSCRIPTION_ARN);
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_ARN,
      StatementId: 'playground-sns-orders',
      Action: 'lambda:InvokeFunction',
      Principal: 'sns.amazonaws.com',
      SourceArn: TOPIC_ARN,
    });
    expect(snsMock.commandCalls(SubscribeCommand)[0]?.args[0].input).toMatchObject({
      Protocol: 'lambda',
      Endpoint: FUNCTION_ARN,
    });
  });

  it('should not subscribe the function when its permission cannot be added', async () => {
    // Arrange
    const notFound = Object.assign(new Error(`Function not found: ${FUNCTION_ARN}`), {
      name: 'ResourceNotFoundException',
    });
    lambdaMock.on(AddPermissionCommand).rejects(notFound);

    // Act
    const creation = service.createSubscription({
      topicArn: TOPIC_ARN,
      protocol: 'lambda',
      endpoint: FUNCTION_ARN,
      allowFunctionInvoke: true,
    });

    // Assert
    await expect(creation).rejects.toMatchObject({ name: 'ResourceNotFoundException' });
    expect(snsMock.commandCalls(SubscribeCommand)).toHaveLength(0);
  });

  it('should leave the function policy alone unless asked', async () => {
    // Arrange
    snsMock.on(SubscribeCommand).resolves({ SubscriptionArn: SUBSCRIPTION_ARN });

    // Act
    await service.createSubscription({
      topicArn: TOPIC_ARN,
      protocol: 'lambda',
      endpoint: FUNCTION_ARN,
    });

    // Assert
    expect(lambdaMock.calls()).toHaveLength(0);
  });

  it('should list subscriptions from every page', async () => {
    snsMock
      .on(ListSubscriptionsCommand)
      .resolvesOnce({
        Subscriptions: [{ SubscriptionArn: SUBSCRIPTION_ARN, TopicArn: TOPIC_ARN }],
        NextToken: 'next',
      })
      .resolvesOnce({
        Subscriptions: [{ SubscriptionArn: 'PendingConfirmation', TopicArn: TOPIC_ARN }],
      });

    const subscriptions = await service.listSubscriptions();

    expect(subscriptions.map((subscription) => subscription.status)).toEqual([
      'Confirmed',
      'Pending confirmation',
    ]);
  });
});
