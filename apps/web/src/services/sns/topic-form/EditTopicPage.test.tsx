import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { snsPaths } from '../sns-paths';
import { createTopicDetail, topicApiUrl } from '../sns-test-data';
import type { TopicDetail } from '../sns-types';

function mockTopic(topic: TopicDetail) {
  const topicUrl = topicApiUrl(topic.arn);
  return mockApi({
    [`GET ${topicUrl}`]: { body: { topic } },
    [`PATCH ${topicUrl}`]: { status: 204 },
    [`PUT ${topicUrl}/tags`]: { status: 204 },
    [`${topicUrl}/subscriptions`]: { body: { subscriptions: [] } },
  });
}

describe('EditTopicPage', () => {
  it('should prefill the form and keep the type and name read-only', async () => {
    // Arrange
    const topic = createTopicDetail({ name: 'orders', displayName: 'Orders' });
    mockTopic(topic);

    // Act
    renderApp(snsPaths.editTopic(topic.arn));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit topic' })).toBeVisible();
    expect(screen.getByPlaceholderText('My Topic')).toHaveValue('Orders');
    expect(screen.queryByPlaceholderText('MyTopic')).not.toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('orders')).toBeInTheDocument();
    expect(screen.getByLabelText('Access policy JSON')).toHaveValue(
      JSON.stringify(JSON.parse(topic.policy ?? ''), null, 2),
    );
  });

  it('should send only the changed attribute and the new tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({ name: 'orders', tags: { team: 'checkout' } });
    const fetchMock = mockTopic(topic);
    renderApp(snsPaths.editTopic(topic.arn));
    await user.type(await screen.findByPlaceholderText('My Topic'), 'Orders');
    const tagValueInput = screen.getByDisplayValue('checkout');
    await user.clear(tagValueInput);
    await user.type(tagValueInput, 'payments');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Topic orders updated successfully.')).toBeVisible();
    const topicUrl = topicApiUrl(topic.arn);
    expect(getRequestBodies(fetchMock, 'PATCH', topicUrl)).toEqual([
      { attributes: { DisplayName: 'Orders' } },
    ]);
    expect(getRequestBodies(fetchMock, 'PUT', `${topicUrl}/tags`)).toEqual([
      { tags: { team: 'payments' } },
    ]);
  });

  it('should skip the tags call when the tags did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({ name: 'orders', tags: { team: 'checkout' } });
    const fetchMock = mockTopic(topic);
    renderApp(snsPaths.editTopic(topic.arn));
    await user.click(await screen.findByRole('radio', { name: /^Use active tracing/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Topic orders updated successfully.');
    const topicUrl = topicApiUrl(topic.arn);
    expect(getRequestBodies(fetchMock, 'PATCH', topicUrl)).toEqual([
      { attributes: { TracingConfig: 'Active' } },
    ]);
    expect(getRequestBodies(fetchMock, 'PUT', `${topicUrl}/tags`)).toHaveLength(0);
  });

  it('should show the high throughput scope of a FIFO topic as read-only', async () => {
    // Arrange
    const topic = createTopicDetail({
      name: 'orders.fifo',
      type: 'FIFO',
      fifoThroughputScope: 'Topic',
    });
    mockTopic(topic);

    // Act
    renderApp(snsPaths.editTopic(topic.arn));

    // Assert
    expect(await screen.findByText('Topic scope')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /^Topic scope/ })).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Turn on message deduplication/ }),
    ).toBeInTheDocument();
  });

  it('should show a not found message when the topic does not exist', async () => {
    // Arrange
    const topic = createTopicDetail({ name: 'missing' });
    mockApi({
      [topicApiUrl(topic.arn)]: {
        status: 404,
        body: errorBody('NotFoundException', 'Topic does not exist'),
      },
    });

    // Act
    renderApp(snsPaths.editTopic(topic.arn));

    // Assert
    expect(await screen.findByText('Topic not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to Topics' })).toBeInTheDocument();
  });
});
