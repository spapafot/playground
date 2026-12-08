import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../test/test-utils';
import { createEventSourceMapping } from '../lambda/lambda-test-data';
import { createQueueDetail } from './sqs-test-data';

const QUEUE_NAME = 'orders';
const QUEUE_API_PATH = `/api/sqs/queues/${QUEUE_NAME}`;
const SUBSCRIBE_PATH = `/sqs/queues/${QUEUE_NAME}/subscribe-to-sns-topic`;
const CONFIGURE_PATH = `/sqs/queues/${QUEUE_NAME}/configure-lambda-trigger`;
const FUNCTION_NAME = 'order-worker';
const MAPPINGS_URL = `/api/lambda/functions/${FUNCTION_NAME}/event-source-mappings`;
const queue = createQueueDetail({ name: QUEUE_NAME });
const fifoQueue = createQueueDetail({ name: 'orders.fifo', type: 'FIFO' });
const topics = [
  {
    name: 'order-events',
    arn: 'arn:aws:sns:us-east-1:000000000000:order-events',
    type: 'Standard',
  },
  {
    name: 'order-events.fifo',
    arn: 'arn:aws:sns:us-east-1:000000000000:order-events.fifo',
    type: 'FIFO',
  },
];
const functionOptions = [
  {
    functionName: FUNCTION_NAME,
    functionArn: `arn:aws:lambda:us-east-1:000000000000:function:${FUNCTION_NAME}`,
    runtime: 'nodejs26.x',
  },
];

function queueRoutes() {
  const mappingsQuery = new URLSearchParams({ eventSourceArn: queue.arn }).toString();
  return {
    [QUEUE_API_PATH]: { body: { queue } },
    '/api/sns/subscriptions': { body: { subscriptions: [] } },
    [`/api/lambda/event-source-mappings?${mappingsQuery}`]: {
      body: { eventSourceMappings: [] },
    },
    '/api/lambda/functions': { body: { functions: functionOptions } },
  };
}

describe('SubscribeToTopicPage', () => {
  it('should subscribe the queue and let the topic send to it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...queueRoutes(),
      '/api/sns/topics': { body: { topics } },
      'POST /api/sns/subscriptions': { status: 201, body: { arn: `${topics[0]?.arn}:1` } },
    });
    renderApp(SUBSCRIBE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Amazon SNS topic/ }));
    await user.click(await screen.findByRole('option', { name: /order-events/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Queue ${QUEUE_NAME} was subscribed to the topic order-events.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/sns/subscriptions')).toEqual([
      {
        topicArn: topics[0]?.arn,
        protocol: 'sqs',
        endpoint: queue.arn,
        allowQueueAccess: true,
      },
    ]);
  });

  it('should offer only FIFO topics to a FIFO queue', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`/api/sqs/queues/${encodeURIComponent(fifoQueue.name)}`]: { body: { queue: fifoQueue } },
      '/api/sns/topics': { body: { topics } },
    });
    renderApp(`/sqs/queues/${encodeURIComponent(fifoQueue.name)}/subscribe-to-sns-topic`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Amazon SNS topic/ }));

    // Assert
    expect(await screen.findByRole('option', { name: /order-events\.fifo/ })).toBeVisible();
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('should ask for a topic before subscribing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...queueRoutes(), '/api/sns/topics': { body: { topics } } });
    renderApp(SUBSCRIBE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('Choose a topic.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/sns/subscriptions')).toEqual([]);
  });
});

describe('ConfigureLambdaTriggerPage', () => {
  it('should create an active trigger for the chosen function', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...queueRoutes(),
      [`POST ${MAPPINGS_URL}`]: {
        status: 201,
        body: { eventSourceMapping: createEventSourceMapping(QUEUE_NAME) },
      },
    });
    renderApp(CONFIGURE_PATH);
    const functionField = await screen.findByRole('combobox', { name: /Lambda function/ });

    // Act
    await user.type(functionField, FUNCTION_NAME);
    await user.clear(screen.getByRole('spinbutton', { name: 'Batch size' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Batch size' }), '5');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(
        `Lambda function ${FUNCTION_NAME} was configured to process messages from queue ${QUEUE_NAME}.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MAPPINGS_URL)).toEqual([
      {
        eventSourceArn: queue.arn,
        enabled: true,
        batchSize: 5,
        maximumBatchingWindowInSeconds: 0,
      },
    ]);
  });

  it('should explain the missing execution role permissions', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...queueRoutes(),
      [`POST ${MAPPINGS_URL}`]: {
        status: 400,
        body: errorBody(
          'InvalidParameterValueException',
          'The function execution role does not have permissions to call ReceiveMessage on SQS',
        ),
      },
    });
    renderApp(CONFIGURE_PATH);

    // Act
    await user.type(
      await screen.findByRole('combobox', { name: /Lambda function/ }),
      FUNCTION_NAME,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText("The function's execution role can't read this queue"),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Permissions' })).toHaveAttribute(
      'href',
      `/lambda/functions/${FUNCTION_NAME}?tab=configure&subtab=permissions`,
    );
  });

  it('should refuse a batch size above 10 for a FIFO queue', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`/api/sqs/queues/${encodeURIComponent(fifoQueue.name)}`]: { body: { queue: fifoQueue } },
      '/api/lambda/functions': { body: { functions: functionOptions } },
    });
    renderApp(`/sqs/queues/${encodeURIComponent(fifoQueue.name)}/configure-lambda-trigger`);

    // Act
    await user.type(
      await screen.findByRole('combobox', { name: /Lambda function/ }),
      FUNCTION_NAME,
    );
    await user.clear(screen.getByRole('spinbutton', { name: 'Batch size' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Batch size' }), '20');
    await user.type(screen.getByRole('spinbutton', { name: 'Batch window' }), '5');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('Enter a batch size between 1 and 10 for a FIFO queue.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MAPPINGS_URL)).toEqual([]);
  });
});
