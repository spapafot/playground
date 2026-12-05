import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { QueueDetail } from '../../api/types';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../test/test-utils';

const QUEUE_PATH = '/sqs/queues/orders';
const QUEUE_API_PATH = '/api/sqs/queues/orders';

const queue: QueueDetail = {
  name: 'orders',
  url: 'https://sqs.us-east-1.amazonaws.com/000000000000/orders',
  arn: 'arn:aws:sqs:us-east-1:000000000000:orders',
  type: 'Standard',
  createdTimestamp: '2026-11-14T08:00:00.000Z',
  lastModifiedTimestamp: '2026-11-14T08:00:00.000Z',
  messagesAvailable: 7,
  messagesInFlight: 2,
  messagesDelayed: 0,
  encryption: 'Amazon SQS key (SSE-SQS)',
  contentBasedDeduplication: null,
  attributes: {
    VisibilityTimeout: '30',
    MaximumMessageSize: '262144',
    MessageRetentionPeriod: '345600',
    DelaySeconds: '0',
    ReceiveMessageWaitTimeSeconds: '0',
    RedrivePolicy: JSON.stringify({
      deadLetterTargetArn: 'arn:aws:sqs:us-east-1:000000000000:orders-dlq',
      maxReceiveCount: 5,
    }),
  },
  tags: { team: 'checkout' },
};

describe('QueueDetailPage', () => {
  describe('when the queue exists', () => {
    it('should show the queue name, ARN and formatted attributes', async () => {
      // Arrange
      mockApi({ [QUEUE_API_PATH]: { body: { queue } } });

      // Act
      renderApp(QUEUE_PATH);

      // Assert
      expect(await screen.findByText(queue.arn)).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'orders' })).toBeInTheDocument();
      expect(screen.getByText('256 KiB')).toBeInTheDocument();
      expect(screen.getByText('4 Days')).toBeInTheDocument();
    });

    it('should show the empty access policy state when the queue has no policy', async () => {
      // Arrange
      mockApi({ [QUEUE_API_PATH]: { body: { queue } } });

      // Act
      renderApp(QUEUE_PATH);

      // Assert
      expect(await screen.findByText('No access policy')).toBeInTheDocument();
    });

    it('should show the redrive target when the Dead-letter queue tab is opened', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [QUEUE_API_PATH]: { body: { queue } } });
      renderApp(QUEUE_PATH);

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Dead-letter queue' }));

      // Assert
      expect(
        await screen.findByText('arn:aws:sqs:us-east-1:000000000000:orders-dlq'),
      ).toBeInTheDocument();
    });
  });

  describe('more details', () => {
    it('should list the extra fields in the console order with capitalised units', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [QUEUE_API_PATH]: { body: { queue } } });
      renderApp(QUEUE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'More' }));

      // Assert
      expect(screen.getByText('Default visibility timeout')).toBeInTheDocument();
      expect(screen.getByText('30 Seconds')).toBeInTheDocument();
      expect(
        screen.getByText('Messages in flight (not available to other consumers)'),
      ).toBeInTheDocument();
      expect(screen.getByText('High throughput FIFO')).toBeInTheDocument();
      expect(screen.getByText('Redrive allow policy')).toBeInTheDocument();
    });
  });

  describe('actions', () => {
    it('should delete the queue after typing the confirmation and return to the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${QUEUE_API_PATH}`]: { body: { queue } },
        [`DELETE ${QUEUE_API_PATH}`]: { status: 204 },
        '/api/sqs/queues': { body: { queues: [] } },
      });
      renderApp(QUEUE_PATH);
      await screen.findByText(queue.arn);
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete queue' }));
      const confirmButton = dialog.getByRole('button', { name: 'Delete' });
      expect(confirmButton).toBeDisabled();

      // Act
      await user.type(dialog.getByPlaceholderText('confirm'), 'confirm');
      await user.click(confirmButton);

      // Assert
      expect(await screen.findByText('Queue orders deleted successfully.')).toBeInTheDocument();
      expect(await screen.findByText('No queues')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', QUEUE_API_PATH)).toHaveLength(1);
    });

    it('should keep the queue open and show the error when deletion fails', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [`GET ${QUEUE_API_PATH}`]: { body: { queue } },
        [`DELETE ${QUEUE_API_PATH}`]: {
          status: 500,
          body: errorBody('InternalError', 'The emulator could not delete the queue.'),
        },
      });
      renderApp(QUEUE_PATH);
      await screen.findByText(queue.arn);
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete queue' }));

      // Act
      await user.type(dialog.getByPlaceholderText('confirm'), 'confirm');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('The emulator could not delete the queue.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'orders' })).toBeInTheDocument();
    });

    it('should purge the queue after typing the confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${QUEUE_API_PATH}`]: { body: { queue } },
        [`POST ${QUEUE_API_PATH}/purge`]: { status: 204 },
      });
      renderApp(QUEUE_PATH);
      await screen.findByText(queue.arn);
      await user.click(screen.getByRole('button', { name: 'Purge' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Purge queue' }));

      // Act
      await user.type(dialog.getByPlaceholderText('purge'), 'purge');
      await user.click(dialog.getByRole('button', { name: 'Purge' }));

      // Assert
      expect(await screen.findByText('Queue orders purged successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${QUEUE_API_PATH}/purge`)).toHaveLength(1);
    });

    it('should open the send and receive page from the header', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [QUEUE_API_PATH]: { body: { queue } } });
      renderApp(QUEUE_PATH);
      await screen.findByText(queue.arn);

      // Act
      await user.click(screen.getByRole('button', { name: 'Send and receive messages' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Send and receive messages' }),
      ).toBeInTheDocument();
    });

    it('should say that DLQ redrive is not supported yet', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [QUEUE_API_PATH]: { body: { queue } } });
      renderApp(QUEUE_PATH);
      await screen.findByText(queue.arn);

      // Act
      await user.click(screen.getByRole('button', { name: 'Start DLQ redrive' }));

      // Assert
      expect(await screen.findByText('Not supported by Playground yet')).toBeInTheDocument();
    });
  });

  describe('when the queue does not exist', () => {
    it('should show the error returned by the API', async () => {
      // Arrange
      mockApi({
        [QUEUE_API_PATH]: {
          status: 404,
          body: errorBody('QueueDoesNotExist', 'The specified queue does not exist.'),
        },
      });

      // Act
      renderApp(QUEUE_PATH);

      // Assert
      expect(await screen.findByText('The specified queue does not exist.')).toBeInTheDocument();
    });
  });
});
