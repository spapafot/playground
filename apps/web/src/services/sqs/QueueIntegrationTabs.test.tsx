import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../test/test-utils';
import { createEventSourceMapping } from '../lambda/lambda-test-data';
import { createQueueDetail } from './sqs-test-data';

const QUEUE_NAME = 'orders';
const QUEUE_PATH = `/sqs/queues/${QUEUE_NAME}`;
const QUEUE_API_PATH = `/api/sqs/queues/${QUEUE_NAME}`;
const NOW = new Date('2026-12-08T09:00:00.000Z');
const HOUR_MS = 3_600_000;
const ONE_HOUR_PERIOD_SECONDS = 60;
const queue = createQueueDetail({ name: QUEUE_NAME });
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:order-events';
const SUBSCRIPTION_ARN = `${TOPIC_ARN}:0b6c1a4e-1111-2222-3333-444455556666`;
const MAPPINGS_URL = `/api/lambda/event-source-mappings?${new URLSearchParams({
  eventSourceArn: queue.arn,
}).toString()}`;

function metricsUrl(): string {
  const startTime = NOW.getTime() - HOUR_MS;
  return `${QUEUE_API_PATH}/metrics?startTime=${startTime}&endTime=${NOW.getTime()}&period=${ONE_HOUR_PERIOD_SECONDS}`;
}

function subscription(topicArn: string, endpoint: string, arn: string | null) {
  return { arn, id: null, topicArn, protocol: 'sqs', endpoint, status: 'Confirmed', owner: '' };
}

describe('Queue integration tabs', () => {
  beforeEach(() => {
    // Only Date is faked: the graphs ask for a window that ends now, and timers must keep running
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should list the tabs in the console order', async () => {
    // Arrange
    mockApi({ [QUEUE_API_PATH]: { body: { queue } } });

    // Act
    renderApp(QUEUE_PATH);

    // Assert
    const tabList = await screen.findByRole('tablist', { name: 'Queue settings' });
    expect(
      within(tabList)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual([
      'Queue policies',
      'Monitoring',
      'SNS subscriptions',
      'Lambda triggers',
      'EventBridge Pipes',
      'Dead-letter queue',
      'Tagging',
      'Encryption',
      'Dead-letter queue redrive tasks',
    ]);
  });

  describe('Monitoring', () => {
    it('should graph the nine queue metrics for the last hour', async () => {
      // Arrange
      mockApi({
        [QUEUE_API_PATH]: { body: { queue } },
        [metricsUrl()]: {
          body: {
            metrics: [
              {
                id: 'messagesSent',
                label: 'NumberOfMessagesSent',
                points: [{ timestamp: '2026-12-08T08:30:00.000Z', value: 2 }],
              },
            ],
          },
        },
      });

      // Act
      renderApp(`${QUEUE_PATH}?tab=monitoring`);

      // Assert
      expect(await screen.findByText('NumberOfMessagesSent')).toBeInTheDocument();
      for (const title of [
        'Approximate Number Of Messages Visible',
        'Approximate Age Of Oldest Message',
        'Approximate Number Of Messages Not Visible',
        'Approximate Number Of Messages Delayed',
        'Number Of Messages Sent',
        'Number Of Messages Received',
        'Number Of Messages Deleted',
        'Number Of Empty Receives',
        'Sent Message Size',
      ]) {
        expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
      }
      expect(screen.getByRole('button', { name: '1h', pressed: true })).toBeInTheDocument();
    });
  });

  describe('SNS subscriptions', () => {
    it("should list only this queue's subscriptions", async () => {
      // Arrange
      mockApi({
        [QUEUE_API_PATH]: { body: { queue } },
        '/api/sns/subscriptions': {
          body: {
            subscriptions: [
              subscription(TOPIC_ARN, queue.arn, SUBSCRIPTION_ARN),
              subscription(
                'arn:aws:sns:us-east-1:000000000000:other',
                'arn:aws:sqs:us-east-1:000000000000:other-queue',
                'arn:aws:sns:us-east-1:000000000000:other:1',
              ),
            ],
          },
        },
      });

      // Act
      renderApp(`${QUEUE_PATH}?tab=sns-subscriptions`);

      // Assert
      const table = await screen.findByRole('table', { name: 'SNS subscriptions' });
      expect(await within(table).findByRole('link', { name: SUBSCRIPTION_ARN })).toBeVisible();
      expect(within(table).getByRole('link', { name: TOPIC_ARN })).toBeVisible();
      expect(within(table).queryByText(/other-queue|:other$/)).not.toBeInTheDocument();
      expect(screen.getByText('(1)')).toBeInTheDocument();
    });

    it('should open the subscribe page from the empty state', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [QUEUE_API_PATH]: { body: { queue } },
        '/api/sns/subscriptions': { body: { subscriptions: [] } },
        '/api/sns/topics': { body: { topics: [] } },
      });
      renderApp(`${QUEUE_PATH}?tab=sns-subscriptions`);
      const table = await screen.findByRole('table', { name: 'SNS subscriptions' });
      await within(table).findByText('No SNS subscriptions');

      // Act
      await user.click(
        within(table).getByRole('button', { name: 'Subscribe to Amazon SNS topic' }),
      );

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Subscribe to Amazon SNS topic' }),
      ).toBeVisible();
    });
  });

  describe('Lambda triggers', () => {
    it("should list the queue's triggers with a link to each function", async () => {
      // Arrange
      const mapping = createEventSourceMapping(QUEUE_NAME, {
        eventSourceArn: queue.arn,
        state: 'Enabled',
        batchSize: 5,
      });
      mockApi({
        [QUEUE_API_PATH]: { body: { queue } },
        [MAPPINGS_URL]: { body: { eventSourceMappings: [mapping] } },
      });

      // Act
      renderApp(`${QUEUE_PATH}?tab=lambda-triggers`);

      // Assert
      const table = await screen.findByRole('table', { name: 'Lambda triggers' });
      const functionLink = await within(table).findByRole('link', {
        name: mapping.functionArn ?? '',
      });
      expect(functionLink).toHaveAttribute(
        'href',
        '/lambda/functions/my-function?tab=configure&subtab=triggers',
      );
      expect(within(table).getByText('Enabled')).toBeVisible();
      expect(within(table).getByText('5')).toBeVisible();
    });

    it('should show the empty state with the configure action', async () => {
      // Arrange
      mockApi({
        [QUEUE_API_PATH]: { body: { queue } },
        [MAPPINGS_URL]: { body: { eventSourceMappings: [] } },
      });

      // Act
      renderApp(`${QUEUE_PATH}?tab=lambda-triggers`);

      // Assert
      const table = await screen.findByRole('table', { name: 'Lambda triggers' });
      expect(await within(table).findByText('No Lambda triggers')).toBeVisible();
      expect(
        within(table).getByRole('button', { name: 'Configure Lambda function trigger' }),
      ).toBeVisible();
    });
  });

  describe('EventBridge Pipes', () => {
    it('should list the pipes that read from the queue and offer to create one', async () => {
      // Arrange
      const pipe = {
        name: 'orders-pipe',
        arn: 'arn:aws:pipes:us-east-1:000000000000:pipe/orders-pipe',
        state: 'RUNNING',
        sourceArn: queue.arn,
        sourceKind: 'sqs',
        enrichmentArn: null,
        targetArn: TOPIC_ARN,
        targetKind: 'sns',
        modifiedAt: null,
      };
      mockApi({
        [QUEUE_API_PATH]: { body: { queue } },
        [`/api/eventbridge/pipes?source=${encodeURIComponent(queue.arn)}`]: {
          body: { pipes: [pipe] },
        },
      });
      const user = userEvent.setup();

      // Act
      renderApp(`${QUEUE_PATH}?tab=eventbridge-pipes`);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders-pipe' })).toHaveAttribute(
        'href',
        '/eventbridge/pipes/orders-pipe',
      );
      expect(screen.getByRole('link', { name: 'order-events' })).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Connect to EventBridge Pipes' }));
      expect(await screen.findByRole('combobox', { name: /SQS queue/ })).toHaveValue(queue.arn);
    });
  });
});
