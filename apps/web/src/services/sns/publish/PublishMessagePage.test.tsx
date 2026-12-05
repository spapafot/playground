import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createTopicDetail, topicApiUrl } from '../sns-test-data';
import type { TopicDetail } from '../sns-types';

const BODY_LABEL = 'Message body to send to the endpoint';

function publishPagePath(topic: TopicDetail): string {
  return `/sns/topics/${encodeURIComponent(topic.arn)}/publish`;
}

function publishApiUrl(topic: TopicDetail): string {
  return `${topicApiUrl(topic.arn)}/publish`;
}

function mockPublishApi(topic: TopicDetail, sequenceNumber: string | null = null) {
  return mockApi({
    [`GET ${topicApiUrl(topic.arn)}`]: { body: { topic } },
    [`${topicApiUrl(topic.arn)}/subscriptions`]: { body: { subscriptions: [] } },
    [`POST ${publishApiUrl(topic)}`]: {
      status: 201,
      body: { messageId: 'message-1', sequenceNumber },
    },
  });
}

async function chooseAttributeType(
  user: ReturnType<typeof userEvent.setup>,
  rowNumber: number,
  type: string,
): Promise<void> {
  await user.click(screen.getByRole('button', { name: new RegExp(`Attribute type ${rowNumber}`) }));
  await user.click(await screen.findByRole('option', { name: type }));
}

function clickPublish(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Publish message' }));
}

describe('PublishMessagePage', () => {
  it('should publish the subject, body and attributes to a Standard topic', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail();
    const fetchMock = mockPublishApi(topic);
    renderApp(publishPagePath(topic));
    await user.type(await screen.findByPlaceholderText('Enter message subject'), 'Order update');
    fireEvent.change(screen.getByLabelText(BODY_LABEL), { target: { value: 'order 42 shipped' } });
    await chooseAttributeType(user, 1, 'String');
    await user.type(screen.getByLabelText('Attribute name 1'), 'kind');
    await user.type(screen.getByLabelText('Attribute value 1'), 'shipping');
    await user.click(screen.getByRole('button', { name: 'Add another attribute' }));
    await chooseAttributeType(user, 2, 'Number');
    await user.type(screen.getByLabelText('Attribute name 2'), 'count');
    await user.type(screen.getByLabelText('Attribute value 2'), '3');

    // Act
    await clickPublish(user);

    // Assert
    expect(
      await screen.findByText('Message published to topic orders successfully.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Message ID: message-1.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', publishApiUrl(topic))).toEqual([
      {
        subject: 'Order update',
        message: 'order 42 shipped',
        attributes: [
          { name: 'kind', type: 'String', value: 'shipping' },
          { name: 'count', type: 'Number', value: '3' },
        ],
      },
    ]);
  });

  it('should require the group and deduplication IDs before publishing to a FIFO topic', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({ name: 'payments.fifo', type: 'FIFO' });
    const fetchMock = mockPublishApi(topic, '00000000000000000001');
    renderApp(publishPagePath(topic));
    fireEvent.change(await screen.findByLabelText(BODY_LABEL), { target: { value: 'paid' } });

    // Act
    await clickPublish(user);

    // Assert
    expect(await screen.findByText('Enter a message group ID.')).toBeInTheDocument();
    expect(screen.getByText('Enter a message deduplication ID.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', publishApiUrl(topic))).toHaveLength(0);
  });

  it('should send the group and deduplication IDs to a FIFO topic', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail({ name: 'payments.fifo', type: 'FIFO' });
    const fetchMock = mockPublishApi(topic, '00000000000000000001');
    renderApp(publishPagePath(topic));
    fireEvent.change(await screen.findByLabelText(BODY_LABEL), { target: { value: 'paid' } });
    await user.type(screen.getByPlaceholderText('Enter message group ID'), 'group-1');
    await user.type(screen.getByPlaceholderText('Enter message deduplication ID'), 'dedup-1');

    // Act
    await clickPublish(user);

    // Assert
    expect(
      await screen.findByText('Message ID: message-1. Sequence number: 00000000000000000001.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', publishApiUrl(topic))).toEqual([
      { message: 'paid', messageGroupId: 'group-1', messageDeduplicationId: 'dedup-1' },
    ]);
  });

  it('should not publish a custom payload without a default entry', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail();
    const fetchMock = mockPublishApi(topic);
    renderApp(publishPagePath(topic));
    await user.click(
      await screen.findByRole('radio', { name: /Custom payload for each delivery protocol/ }),
    );
    fireEvent.change(screen.getByLabelText(BODY_LABEL), { target: { value: '{"sqs":"x"}' } });

    // Act
    await clickPublish(user);

    // Assert
    expect(await screen.findByText(/must be a JSON object with a "default" key/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', publishApiUrl(topic))).toHaveLength(0);
  });

  it('should send a custom payload with the json message structure', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = createTopicDetail();
    const fetchMock = mockPublishApi(topic);
    renderApp(publishPagePath(topic));
    await user.click(
      await screen.findByRole('radio', { name: /Custom payload for each delivery protocol/ }),
    );
    const customBody = '{"default":"fallback","sqs":"for queues"}';
    fireEvent.change(screen.getByLabelText(BODY_LABEL), { target: { value: customBody } });

    // Act
    await clickPublish(user);

    // Assert
    expect(
      await screen.findByText('Message published to topic orders successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', publishApiUrl(topic))).toEqual([
      { message: customBody, messageStructure: 'json' },
    ]);
  });
});
