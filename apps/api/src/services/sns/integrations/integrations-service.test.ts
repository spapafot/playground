import { CloudWatchClient, DescribeAlarmsCommand } from '@aws-sdk/client-cloudwatch';
import {
  EventBridgeClient,
  ListEventBusesCommand,
  ListRuleNamesByTargetCommand,
} from '@aws-sdk/client-eventbridge';
import { ListPipesCommand, PipesClient } from '@aws-sdk/client-pipes';
import {
  GetBucketNotificationConfigurationCommand,
  ListBucketsCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { ListSchedulesCommand, SchedulerClient } from '@aws-sdk/client-scheduler';
import { mockClient } from 'aws-sdk-client-mock';
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../sns-test-context.js';
import { listTopicIntegrations } from './integrations-service.js';

const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:orders';
const LONGER_TOPIC_ARN = `${TOPIC_ARN}-archive`;

describe('listTopicIntegrations', () => {
  it('should find the resources that send to the topic and no similar one', async () => {
    // Arrange
    mockClient(CloudWatchClient)
      .on(DescribeAlarmsCommand)
      .resolves({
        MetricAlarms: [
          { AlarmName: 'too-many-orders', OKActions: [TOPIC_ARN] },
          { AlarmName: 'other', AlarmActions: [LONGER_TOPIC_ARN] },
        ],
      });
    mockClient(EventBridgeClient)
      .on(ListEventBusesCommand)
      .resolves({ EventBuses: [{ Name: 'default' }, { Name: 'shop' }] })
      .on(ListRuleNamesByTargetCommand, { EventBusName: 'default' })
      .resolves({ RuleNames: [] })
      .on(ListRuleNamesByTargetCommand, { EventBusName: 'shop' })
      .resolves({ RuleNames: ['order-created'] });
    mockClient(PipesClient)
      .on(ListPipesCommand)
      .resolves({
        Pipes: [
          { Name: 'orders-pipe', Target: TOPIC_ARN },
          { Name: 'other-pipe', Target: LONGER_TOPIC_ARN },
        ],
      });
    mockClient(SchedulerClient)
      .on(ListSchedulesCommand)
      .resolves({
        Schedules: [
          { Name: 'nightly', GroupName: 'reports', Target: { Arn: TOPIC_ARN } },
          { Name: 'other', GroupName: 'reports', Target: { Arn: LONGER_TOPIC_ARN } },
        ],
      });
    mockClient(S3Client)
      .on(ListBucketsCommand)
      .resolves({ Buckets: [{ Name: 'uploads' }, { Name: 'logs' }] })
      .on(GetBucketNotificationConfigurationCommand, { Bucket: 'uploads' })
      .resolves({
        TopicConfigurations: [{ TopicArn: TOPIC_ARN, Events: ['s3:ObjectCreated:*'] }],
      })
      .on(GetBucketNotificationConfigurationCommand, { Bucket: 'logs' })
      .resolves({});

    // Act
    const integrations = await listTopicIntegrations(createTestContext(), TOPIC_ARN);

    // Assert
    expect(integrations).toEqual([
      { type: 'alarm', name: 'too-many-orders', parent: null },
      { type: 'rule', name: 'order-created', parent: 'shop' },
      { type: 'pipe', name: 'orders-pipe', parent: null },
      { type: 'schedule', name: 'nightly', parent: 'reports' },
      { type: 'bucket', name: 'uploads', parent: null },
    ]);
  });
});
