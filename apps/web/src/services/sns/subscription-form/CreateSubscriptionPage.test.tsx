import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createQueueDetail } from '../../sqs/sqs-test-data';
import {
  createSubscriptionDetail,
  createTopicSummary,
  subscriptionApiUrl,
  topicArnFor,
} from '../sns-test-data';

const SUBSCRIPTIONS_API_PATH = '/api/sns/subscriptions';
const TOPIC_ARN = topicArnFor('orders');
const FIFO_TOPIC_ARN = topicArnFor('orders.fifo');
const QUEUE = createQueueDetail({ name: 'orders-queue' });
const CREATED_SUBSCRIPTION = createSubscriptionDetail();
const CREATED_ARN = CREATED_SUBSCRIPTION.arn ?? '';

function createPathFor(topicArn?: string): string {
  return topicArn
    ? `/sns/subscriptions/create?topicArn=${encodeURIComponent(topicArn)}`
    : '/sns/subscriptions/create';
}

function mockCreateApi() {
  return mockApi({
    '/api/sns/topics': {
      body: { topics: [createTopicSummary('orders'), createTopicSummary('orders.fifo')] },
    },
    '/api/sqs/queues': { body: { queues: [QUEUE] } },
    [`POST ${SUBSCRIPTIONS_API_PATH}`]: { status: 201, body: { arn: CREATED_ARN } },
    [subscriptionApiUrl(CREATED_ARN)]: { body: { subscription: CREATED_SUBSCRIPTION } },
  });
}

type User = ReturnType<typeof userEvent.setup>;

async function chooseProtocol(user: User, protocolLabel: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /^Protocol/ }));
  await user.click(await screen.findByRole('option', { name: protocolLabel }));
}

function clickCreate(user: User): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Create subscription' }));
}

describe('CreateSubscriptionPage', () => {
  it('should prefill the topic ARN from the address', async () => {
    // Arrange
    mockCreateApi();

    // Act
    renderApp(createPathFor(TOPIC_ARN));

    // Assert
    expect(await screen.findByRole('combobox', { name: 'Topic ARN' })).toHaveValue(TOPIC_ARN);
    expect(screen.getByRole('heading', { level: 1, name: 'Create subscription' })).toBeVisible();
  });

  it('should send an SQS subscription with raw delivery and a filter policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(createPathFor(TOPIC_ARN));
    await chooseProtocol(user, 'Amazon SQS');
    await user.click(screen.getByRole('combobox', { name: 'Endpoint' }));
    await user.paste(QUEUE.arn);
    await user.click(screen.getByRole('checkbox', { name: 'Enable raw message delivery' }));

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Subscription filter policy' }));
    await user.click(screen.getByRole('radio', { name: 'Message body' }));
    fireEvent.change(screen.getByLabelText('Subscription filter policy JSON'), {
      target: { value: '{"kind":["match"]}' },
    });
    await clickCreate(user);

    // Assert
    expect(
      await screen.findByText(/Subscription to orders created successfully\./),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toEqual([
      {
        topicArn: TOPIC_ARN,
        protocol: 'sqs',
        endpoint: QUEUE.arn,
        attributes: {
          RawMessageDelivery: 'true',
          FilterPolicyScope: 'MessageBody',
          FilterPolicy: '{"kind":["match"]}',
        },
      },
    ]);
  });

  it('should offer only Amazon SQS for a FIFO topic', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi();
    renderApp(createPathFor(FIFO_TOPIC_ARN));

    // Act
    await user.click(await screen.findByRole('button', { name: /^Protocol/ }));

    // Assert
    expect(await screen.findByRole('option', { name: 'Amazon SQS' })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('should not send the request while the email address is invalid', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(createPathFor(TOPIC_ARN));
    await chooseProtocol(user, 'Email');
    await user.type(screen.getByRole('textbox', { name: 'Endpoint' }), 'not-an-email');

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(
      screen.getByText('After your subscription is created, you must confirm it.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toHaveLength(0);
  });

  it('should require a topic and a protocol before sending anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(createPathFor());
    await screen.findByRole('combobox', { name: 'Topic ARN' });

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Enter a topic ARN.')).toBeInTheDocument();
    expect(screen.getByText('Choose a protocol.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toHaveLength(0);
  });

  it('should send the chosen dead-letter queue as the redrive policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(createPathFor(TOPIC_ARN));
    await chooseProtocol(user, 'AWS Lambda');
    await user.type(
      screen.getByRole('textbox', { name: 'Endpoint' }),
      'arn:aws:lambda:us-east-1:000000000000:function:handler',
    );

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Redrive policy (dead-letter queue)' }));
    await user.click(screen.getByRole('button', { name: /^Dead-letter queue/ }));
    const listbox = await screen.findByRole('listbox');
    await user.click(within(listbox).getByRole('option', { name: QUEUE.arn }));
    await clickCreate(user);

    // Assert
    await screen.findByText(/Subscription to orders created successfully\./);
    const [body] = getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH) as [
      { attributes: Record<string, string> },
    ];
    expect(JSON.parse(body.attributes.RedrivePolicy ?? '')).toEqual({
      deadLetterTargetArn: QUEUE.arn,
    });
  });
});
