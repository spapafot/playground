import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createQueueDetail } from '../sqs-test-data';
import type { MessageMoveTask } from './redrive-api';

const QUEUE_NAME = 'orders-dlq';
const QUEUE_API_PATH = `/api/sqs/queues/${QUEUE_NAME}`;
const TASKS_API_PATH = `${QUEUE_API_PATH}/message-move-tasks`;
const REDRIVE_PATH = `/sqs/queues/${QUEUE_NAME}/dlq-redrive`;
const TASKS_TAB_PATH = `/sqs/queues/${QUEUE_NAME}?tab=redrive-tasks`;
const queue = createQueueDetail({ name: QUEUE_NAME, messagesAvailable: 3 });
const sourceQueue = createQueueDetail({ name: 'orders' });
const fifoQueue = createQueueDetail({ name: 'orders.fifo', type: 'FIFO' });

function createTask(changes: Partial<MessageMoveTask> = {}): MessageMoveTask {
  return {
    taskHandle: null,
    status: 'COMPLETED',
    sourceArn: queue.arn,
    destinationArn: null,
    maxMessagesPerSecond: null,
    messagesMoved: 3,
    messagesToMove: 3,
    failureReason: null,
    startedAt: '2026-12-08T09:00:00.000Z',
    ...changes,
  };
}

function redriveRoutes(tasks: MessageMoveTask[] = []) {
  return {
    '/api/sqs/queues': { body: { queues: [queue, sourceQueue, fifoQueue] } },
    [QUEUE_API_PATH]: { body: { queue } },
    [`${QUEUE_API_PATH}/dead-letter-sources`]: { body: { queueNames: ['orders'] } },
    [`GET ${TASKS_API_PATH}`]: { body: { messageMoveTasks: tasks } },
    [`POST ${TASKS_API_PATH}`]: { status: 201, body: { taskHandle: 'handle-1' } },
  };
}

describe('StartRedrivePage', () => {
  it('should send the messages back to their source queues and open the tasks tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(redriveRoutes([createTask()]));
    renderApp(`/sqs/queues/${QUEUE_NAME}`);
    await user.click(await screen.findByRole('button', { name: 'Start DLQ redrive' }));
    expect(await screen.findByText(/the queue they came from: orders\./)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Redrive messages' }));

    // Assert
    expect(
      await screen.findByText(`Started the redrive from queue ${QUEUE_NAME}.`),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('table', { name: 'Dead-letter queue redrive tasks' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TASKS_API_PATH)).toEqual([{}]);
  });

  it('should send a custom destination and velocity', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(redriveRoutes());
    renderApp(REDRIVE_PATH);
    await user.click(await screen.findByRole('radio', { name: /Redrive to custom destination/ }));
    await user.click(screen.getByRole('radio', { name: /Custom max velocity/ }));

    // Act
    await user.click(screen.getByRole('button', { name: /Destination queue/ }));
    expect(screen.queryByRole('option', { name: /orders\.fifo/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /orders/ }));
    await user.type(screen.getByRole('spinbutton', { name: /Messages per second/ }), '25');
    await user.click(screen.getByRole('button', { name: 'Redrive messages' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', TASKS_API_PATH)).toEqual([
        { destinationArn: sourceQueue.arn, maxMessagesPerSecond: 25 },
      ]),
    );
  });

  it('should refuse a custom redrive without a queue or with a velocity over 500', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(redriveRoutes());
    renderApp(REDRIVE_PATH);
    await user.click(await screen.findByRole('radio', { name: /Redrive to custom destination/ }));
    await user.click(screen.getByRole('radio', { name: /Custom max velocity/ }));
    await user.type(screen.getByRole('spinbutton', { name: /Messages per second/ }), '501');

    // Act
    await user.click(screen.getByRole('button', { name: 'Redrive messages' }));

    // Assert
    expect(await screen.findByText('Choose a destination queue.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number between 1 and 500.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TASKS_API_PATH)).toEqual([]);
  });

  it('should not offer a redrive from a queue that is no dead-letter queue', async () => {
    // Arrange
    mockApi({
      ...redriveRoutes(),
      [`${QUEUE_API_PATH}/dead-letter-sources`]: { body: { queueNames: [] } },
    });

    // Act
    renderApp(REDRIVE_PATH);

    // Assert
    expect(await screen.findByText('This queue is not a dead-letter queue')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Redrive messages' })).toBeDisabled();
  });

  it('should keep the form open and show why the redrive failed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...redriveRoutes(),
      [`POST ${TASKS_API_PATH}`]: {
        status: 400,
        body: errorBody('InvalidParameterValue', 'There is already a task running.'),
      },
    });
    renderApp(REDRIVE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Redrive messages' }));

    // Assert
    expect(await screen.findByText('There is already a task running.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Dead-letter queue redrive' }),
    ).toBeInTheDocument();
  });
});

describe('RedriveTasksTab', () => {
  it('should say "1 message per second" for a velocity of 1', async () => {
    // Arrange
    mockApi(redriveRoutes([createTask({ status: 'COMPLETED', maxMessagesPerSecond: 1 })]));

    // Act
    renderApp(TASKS_TAB_PATH);

    // Assert
    expect(await screen.findByText('1 message per second')).toBeInTheDocument();
  });

  it('should list the tasks with their progress, destination and velocity', async () => {
    // Arrange
    mockApi(
      redriveRoutes([
        createTask({
          status: 'CANCELLED',
          messagesMoved: 1,
          messagesToMove: 4,
          destinationArn: sourceQueue.arn,
          maxMessagesPerSecond: 5,
        }),
      ]),
    );

    // Act
    renderApp(TASKS_TAB_PATH);

    // Assert
    const table = within(
      await screen.findByRole('table', { name: 'Dead-letter queue redrive tasks' }),
    );
    expect(await table.findByText('Cancelled')).toBeInTheDocument();
    expect(table.getByText('1 of 4')).toBeInTheDocument();
    expect(table.getByText(sourceQueue.arn)).toBeInTheDocument();
    expect(table.getByText('5 messages per second')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel DLQ redrive' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should cancel the running task', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...redriveRoutes([
        createTask({ status: 'RUNNING', taskHandle: 'handle-1', messagesMoved: 2 }),
      ]),
      [`POST ${TASKS_API_PATH}/cancel`]: { body: { messagesMoved: 2 } },
    });
    renderApp(TASKS_TAB_PATH);
    await screen.findByText('Running');

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel DLQ redrive' }));

    // Assert
    expect(
      await screen.findByText(
        `The redrive from queue ${QUEUE_NAME} was cancelled after 2 messages.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${TASKS_API_PATH}/cancel`)).toEqual([
      { taskHandle: 'handle-1' },
    ]);
  });
});
