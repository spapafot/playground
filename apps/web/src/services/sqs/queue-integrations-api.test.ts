import { describe, expect, it } from 'vitest';

import { mockApi } from '../../test/test-utils';
import { buildQueueMetricWidgets } from './monitoring/queue-metric-widgets';
import { queueIntegrationsApi } from './queue-integrations-api';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:order-events';

describe('queueIntegrationsApi', () => {
  it('should keep only the SQS subscriptions whose endpoint is the queue', async () => {
    // Arrange
    mockApi({
      '/api/sns/subscriptions': {
        body: {
          subscriptions: [
            { arn: `${TOPIC_ARN}:1`, topicArn: TOPIC_ARN, protocol: 'sqs', endpoint: QUEUE_ARN },
            { arn: `${TOPIC_ARN}:2`, topicArn: TOPIC_ARN, protocol: 'email', endpoint: QUEUE_ARN },
            {
              arn: `${TOPIC_ARN}:3`,
              topicArn: TOPIC_ARN,
              protocol: 'sqs',
              endpoint: `${QUEUE_ARN}-dlq`,
            },
          ],
        },
      },
    });

    // Act
    const subscriptions = await queueIntegrationsApi.listQueueSubscriptions(QUEUE_ARN);

    // Assert
    expect(subscriptions.map((subscription) => subscription.arn)).toEqual([`${TOPIC_ARN}:1`]);
  });

  it('should fail with a clear message when a list has an unexpected shape', async () => {
    // Arrange
    mockApi({ '/api/sns/topics': { body: { items: [] } } });

    // Act
    const result = queueIntegrationsApi.listTopics();

    // Assert
    await expect(result).rejects.toThrow('The topics list has an unexpected shape.');
  });
});

describe('buildQueueMetricWidgets', () => {
  it('should return all nine graphs in order, empty when a metric has no series', () => {
    // Arrange
    const sent = { id: 'messagesSent', label: 'NumberOfMessagesSent', points: [] };

    // Act
    const widgets = buildQueueMetricWidgets([sent]);

    // Assert
    expect(widgets).toHaveLength(9);
    expect(widgets[0]).toMatchObject({ id: 'messagesVisible', series: [] });
    expect(widgets.find((widget) => widget.id === 'messagesSent')?.series).toEqual([sent]);
    expect(widgets.at(-1)).toMatchObject({ title: 'Sent Message Size', unit: 'Bytes' });
  });
});
