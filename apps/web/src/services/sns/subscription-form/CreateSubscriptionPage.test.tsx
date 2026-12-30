import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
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
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';
const LAMBDA_FUNCTIONS = [
  { functionName: 'orders-handler', functionArn: FUNCTION_ARN, runtime: 'nodejs22.x' },
];

function createPathFor(topicArn?: string): string {
  return topicArn
    ? `/sns/subscriptions/create?topicArn=${encodeURIComponent(topicArn)}`
    : '/sns/subscriptions/create';
}

function mockCreateApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    '/api/sns/topics': {
      body: { topics: [createTopicSummary('orders'), createTopicSummary('orders.fifo')] },
    },
    '/api/sqs/queues': { body: { queues: [QUEUE] } },
    '/api/lambda/functions': { body: { functions: LAMBDA_FUNCTIONS } },
    [`POST ${SUBSCRIPTIONS_API_PATH}`]: { status: 201, body: { arn: CREATED_ARN } },
    [subscriptionApiUrl(CREATED_ARN)]: { body: { subscription: CREATED_SUBSCRIPTION } },
    ...extraRoutes,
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
        allowQueueAccess: true,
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
    await user.click(screen.getByRole('combobox', { name: 'Endpoint' }));
    await user.paste(FUNCTION_ARN);
    await user.keyboard('{Escape}');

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

  describe('when the topic delivers to a Firehose stream', () => {
    const streamArn = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/orders-archive';
    const roleArn = 'arn:aws:iam::000000000000:role/sns-to-firehose';

    async function subscribe(user: User, chooseStream: () => Promise<void>): Promise<void> {
      renderApp(createPathFor(TOPIC_ARN));
      await chooseProtocol(user, 'Amazon Data Firehose');
      await chooseStream();
      await user.type(screen.getByRole('textbox', { name: 'Subscription role ARN' }), roleArn);
      await clickCreate(user);
      await screen.findByText(/Subscription to orders created successfully\./);
    }

    it('should send the stream that was chosen from the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateApi({
        '/api/firehose/streams': {
          body: { streams: [{ name: 'orders-archive', arn: streamArn, status: 'ACTIVE' }] },
        },
      });

      // Act
      await subscribe(user, async () => {
        await user.click(screen.getByRole('combobox', { name: 'Endpoint' }));
        await user.click(await screen.findByRole('option', { name: /^orders-archive/ }));
      });

      // Assert
      expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toMatchObject([
        { protocol: 'firehose', endpoint: streamArn },
      ]);
    });

    it.each([
      { title: 'is not in the list', list: { body: { streams: [] } } },
      {
        title: 'cannot be looked up',
        list: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
      },
    ])('should take the typed ARN of a stream that $title', async ({ list }) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateApi({ '/api/firehose/streams': list });

      // Act
      await subscribe(user, () =>
        user.type(screen.getByRole('combobox', { name: 'Endpoint' }), streamArn),
      );

      // Assert
      expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toMatchObject([
        { protocol: 'firehose', endpoint: streamArn },
      ]);
    });
  });

  describe('when the topic delivers to a Lambda function', () => {
    it('should send the chosen function ARN and ask to allow the topic to invoke it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateApi();
      renderApp(createPathFor(TOPIC_ARN));
      await chooseProtocol(user, 'AWS Lambda');

      // Act
      await user.type(screen.getByRole('combobox', { name: 'Endpoint' }), 'orders');
      await user.click(await screen.findByRole('option', { name: /^orders-handler/ }));
      await clickCreate(user);

      // Assert
      await screen.findByText(/Subscription to orders created successfully\./);
      expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toEqual([
        {
          topicArn: TOPIC_ARN,
          protocol: 'lambda',
          endpoint: FUNCTION_ARN,
          allowFunctionInvoke: true,
        },
      ]);
    });

    it('should warn and not ask for the permission when the box is cleared', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateApi();
      renderApp(createPathFor(TOPIC_ARN));
      await chooseProtocol(user, 'AWS Lambda');
      await user.click(screen.getByRole('combobox', { name: 'Endpoint' }));
      await user.paste(FUNCTION_ARN);
      await user.keyboard('{Escape}');
      const checkbox = screen.getByRole('checkbox', {
        name: /Allow this topic to invoke the function/,
      });
      expect(checkbox).toBeChecked();

      // Act
      await user.click(checkbox);
      await clickCreate(user);

      // Assert
      expect(
        screen.getByText(/Amazon SNS delivers to this function only if/, { exact: false }),
      ).toBeInTheDocument();
      await screen.findByText(/Subscription to orders created successfully\./);
      const [body] = getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH);
      expect(body).toMatchObject({ allowFunctionInvoke: false });
    });
  });

  it('should not ask for queue access when the SQS box is cleared', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(createPathFor(TOPIC_ARN));
    await chooseProtocol(user, 'Amazon SQS');
    await user.click(screen.getByRole('combobox', { name: 'Endpoint' }));
    await user.paste(QUEUE.arn);
    await user.keyboard('{Escape}');

    // Act
    await user.click(
      screen.getByRole('checkbox', { name: /Allow this topic to send messages to the queue/ }),
    );
    await clickCreate(user);

    // Assert
    expect(
      screen.getByText(/Amazon SNS delivers to this queue only if/, { exact: false }),
    ).toBeInTheDocument();
    await screen.findByText(/Subscription to orders created successfully\./);
    expect(getRequestBodies(fetchMock, 'POST', SUBSCRIPTIONS_API_PATH)).toEqual([
      { topicArn: TOPIC_ARN, protocol: 'sqs', endpoint: QUEUE.arn, allowQueueAccess: false },
    ]);
  });
});
