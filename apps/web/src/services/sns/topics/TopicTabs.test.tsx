import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { snsPaths } from '../sns-paths';
import { createTopicDetail, topicApiUrl } from '../sns-test-data';
import type { TopicDetail, TopicIntegration } from '../sns-types';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/SNSSuccessFeedback';

function mockTopic(topic: TopicDetail, integrations: TopicIntegration[] = []) {
  return mockApi({
    [topicApiUrl(topic.arn)]: { body: { topic } },
    [`${topicApiUrl(topic.arn)}/subscriptions`]: { body: { subscriptions: [] } },
    [`${topicApiUrl(topic.arn)}/integrations`]: { body: { integrations } },
  });
}

describe('TopicTabs', () => {
  it('should list the tabs of a FIFO topic in order', async () => {
    const topic = createTopicDetail({ name: 'orders.fifo' });
    mockTopic(topic);

    renderApp(snsPaths.topic(topic.arn));

    await screen.findByRole('tab', { name: 'Integrations' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Subscriptions',
      'Access policy',
      'Delivery status logging',
      'Archive policy',
      'Encryption',
      'Tags',
      'Integrations',
    ]);
  });

  it('should show the logged protocols with their rate and roles', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({
      deliveryLogging: [
        {
          protocol: 'SQS',
          successRoleArn: ROLE_ARN,
          failureRoleArn: null,
          successSampleRate: 25,
        },
      ],
    });
    mockTopic(topic);
    renderApp(snsPaths.topic(topic.arn));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Delivery status logging' }));

    // Assert
    const row = within(
      (await screen.findByRole('rowheader', { name: 'Amazon SQS' })).closest('tr')!,
    );
    expect(row.getByText('25%')).toBeInTheDocument();
    expect(row.getByText(ROLE_ARN)).toBeInTheDocument();
    expect(row.getByText('-')).toBeInTheDocument();
  });

  it('should show how long a FIFO topic keeps its messages', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({
      name: 'orders.fifo',
      archiveRetentionDays: 30,
      archiveBeginsAt: '2026-12-08T09:00:00.000Z',
    });
    mockTopic(topic);
    renderApp(snsPaths.topic(topic.arn));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Archive policy' }));

    // Assert
    expect(await screen.findByText('30 days')).toBeInTheDocument();
    expect(screen.getByText(/December 8, 2026/)).toBeInTheDocument();
  });

  it('should link the resources that send to the topic', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail();
    mockTopic(topic, [
      { type: 'rule', name: 'order-created', parent: 'shop' },
      { type: 'alarm', name: 'too-many-orders', parent: null },
    ]);
    renderApp(snsPaths.topic(topic.arn));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Integrations' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'order-created' })).toHaveAttribute(
      'href',
      '/eventbridge/rules/shop/order-created',
    );
    expect(screen.getByRole('link', { name: 'too-many-orders' })).toBeInTheDocument();
    expect(screen.getByText('Amazon EventBridge rule')).toBeInTheDocument();
  });
});
