import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { snsPaths } from '../sns-paths';
import {
  createSubscriptionDetail,
  createTopicDetail,
  subscriptionApiUrl,
  topicApiUrl,
  topicArnFor,
} from '../sns-test-data';
import type { SubscriptionDetail } from '../sns-types';

const TOPIC_ARN = topicArnFor('orders.fifo');

function mockSubscription(subscription: SubscriptionDetail) {
  const url = subscriptionApiUrl(subscription.arn ?? '');
  const topic = createTopicDetail({
    name: 'orders.fifo',
    archiveRetentionDays: 30,
    archiveBeginsAt: '2026-12-08T09:00:00.000Z',
  });
  return {
    url,
    fetchMock: mockApi({
      [`GET ${url}`]: { body: { subscription } },
      [`PATCH ${url}`]: { status: 204 },
      [topicApiUrl(TOPIC_ARN)]: { body: { topic } },
    }),
  };
}

describe('ReplayButton', () => {
  it('should refuse an end before the start of the replay', async () => {
    // Arrange
    const user = userEvent.setup();
    const subscription = createSubscriptionDetail({ topicArn: TOPIC_ARN });
    const { url, fetchMock } = mockSubscription(subscription);
    renderApp(snsPaths.subscription(subscription.arn ?? ''));
    await user.click(await screen.findByRole('button', { name: 'Replay' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Start replay' }));
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText(/The archive starts at/);
    await user.click(dialog.getByRole('radio', { name: 'Set an end date and time' }));
    fireEvent.change(dialog.getByLabelText(/^End date and time: date/), {
      target: { value: '2020/01/01' },
    });
    fireEvent.change(dialog.getByLabelText(/^End date and time: time/), {
      target: { value: '00:00:00' },
    });

    // Act
    await user.click(dialog.getByRole('button', { name: 'Start replay' }));

    // Assert
    expect(
      await dialog.findByText('The end time must come after the start time.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([]);
  });

  it('should replay from the start of the archive to the chosen end', async () => {
    // Arrange
    const user = userEvent.setup();
    const subscription = createSubscriptionDetail({ topicArn: TOPIC_ARN });
    const { url, fetchMock } = mockSubscription(subscription);
    renderApp(snsPaths.subscription(subscription.arn ?? ''));
    await user.click(await screen.findByRole('button', { name: 'Replay' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Start replay' }));
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText(/The archive starts at/);

    // Act
    await user.click(dialog.getByRole('radio', { name: 'Set an end date and time' }));
    fireEvent.change(dialog.getByLabelText(/^End date and time: date/), {
      target: { value: '2026/12/08' },
    });
    fireEvent.change(dialog.getByLabelText(/^End date and time: time/), {
      target: { value: '10:30:00' },
    });
    await user.click(dialog.getByRole('button', { name: 'Start replay' }));

    // Assert
    expect(await screen.findByText('Replay started successfully.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'PATCH', url) as [
      { attributes: { ReplayPolicy: string } },
    ];
    expect(JSON.parse(body.attributes.ReplayPolicy)).toEqual({
      PointType: 'Timestamp',
      StartingPoint: '2026-12-08T09:00:00Z',
      EndingPoint: '2026-12-08T10:30:00Z',
    });
  });

  it('should stop a replay by clearing its policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const subscription = createSubscriptionDetail({
      topicArn: TOPIC_ARN,
      replayPolicy: '{"PointType":"Timestamp","StartingPoint":"2026-12-08T09:00:00Z"}',
      replayStatus: 'In progress',
    });
    const { url, fetchMock } = mockSubscription(subscription);
    renderApp(snsPaths.subscription(subscription.arn ?? ''));
    expect(await screen.findByText('In progress')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Replay' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Stop replay' }));

    // Assert
    expect(await screen.findByText('Replay stopped successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([
      { attributes: { ReplayPolicy: '' } },
    ]);
  });

  it('should offer no replay for a Standard topic', async () => {
    const subscription = createSubscriptionDetail();
    mockSubscription(subscription);

    renderApp(snsPaths.subscription(subscription.arn ?? ''));

    expect(await screen.findByText('Subscription Principal')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull();
  });
});
