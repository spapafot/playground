import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { snsPaths } from '../sns-paths';
import { createTopicDetail, topicApiUrl } from '../sns-test-data';
import type { TopicDetail } from '../sns-types';

function mockTopic(topic: TopicDetail) {
  const topicUrl = topicApiUrl(topic.arn);
  return mockApi({
    [`GET ${topicUrl}`]: { body: { topic } },
    [`PATCH ${topicUrl}`]: { status: 204 },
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
    expect(getRequestBodies(fetchMock, 'PATCH', topicApiUrl(topic.arn))).toEqual([
      {
        attributes: { DisplayName: 'Orders' },
        tags: { team: 'payments' },
        loaded: { policy: topic.policy, deliveryPolicy: null, tags: { team: 'checkout' } },
      },
    ]);
  });

  it('should leave the tags out when the tags did not change', async () => {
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
    expect(getRequestBodies(fetchMock, 'PATCH', topicApiUrl(topic.arn))).toEqual([
      {
        attributes: { TracingConfig: 'Active' },
        loaded: { policy: topic.policy, deliveryPolicy: null, tags: topic.tags },
      },
    ]);
  });

  it('should send nothing and go back when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({ name: 'orders', tags: { 'aws:owner': 'stack' } });
    const fetchMock = mockTopic(topic);
    renderApp(snsPaths.editTopic(topic.arn));
    expect(await screen.findByText('Tags of AWS services')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', topicApiUrl(topic.arn))).toHaveLength(0);
  });

  it('should keep the typed policy when it changed elsewhere, and save it the second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({ name: 'orders', tags: { team: 'a' } });
    const changedTopic = { ...topic, policy: '{"Id":"from-the-cli"}', tags: { added: 'x' } };
    const topicUrl = topicApiUrl(topic.arn);
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${topicUrl}`,
        save: `PATCH ${topicUrl}`,
        before: { topic },
        after: { topic: changedTopic },
      }),
      [`${topicUrl}/subscriptions`]: { body: { subscriptions: [] } },
    });
    renderApp(snsPaths.editTopic(topic.arn));
    const editor = await screen.findByLabelText('Access policy JSON');
    fireEvent.change(editor, { target: { value: '{"Id":"typed"}' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('The access policy changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByLabelText('Stored access policy')).toHaveTextContent('from-the-cli');
    expect(editor).toHaveValue('{"Id":"typed"}');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Topic orders updated successfully.')).toBeVisible();
    const attributes = { Policy: '{"Id":"typed"}' };
    expect(getRequestBodies(fetchMock, 'PATCH', topicUrl)).toEqual([
      { attributes, loaded: { policy: topic.policy, deliveryPolicy: null, tags: topic.tags } },
      {
        attributes,
        loaded: { policy: changedTopic.policy, deliveryPolicy: null, tags: topic.tags },
      },
    ]);
  });

  it('should keep the members of the delivery policy that the form does not show', async () => {
    // Arrange
    const user = userEvent.setup();
    const deliveryPolicy = JSON.stringify({
      http: {
        defaultHealthyRetryPolicy: { numRetries: 4 },
        defaultSicklyRetryPolicy: { numRetries: 2 },
      },
    });
    const topic = createTopicDetail({ name: 'orders', deliveryPolicy });
    const fetchMock = mockTopic(topic);
    renderApp(snsPaths.editTopic(topic.arn));
    const retries = await screen.findByLabelText('Number of retries');

    // Act
    await user.clear(retries);
    await user.type(retries, '6');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Topic orders updated successfully.');
    const [body] = getRequestBodies(fetchMock, 'PATCH', topicApiUrl(topic.arn)) as [
      { attributes: { DeliveryPolicy: string } },
    ];
    expect(JSON.parse(body.attributes.DeliveryPolicy)).toEqual({
      http: {
        defaultHealthyRetryPolicy: { numRetries: 6 },
        defaultSicklyRetryPolicy: { numRetries: 2 },
      },
    });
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
