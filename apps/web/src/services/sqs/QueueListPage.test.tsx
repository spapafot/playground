import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { QueueSummary } from '../../api/types';
import { getRequestBodies, mockApi, renderApp } from '../../test/test-utils';

const QUEUES_PATH = '/sqs/queues';
const QUEUES_API_PATH = '/api/sqs/queues';

const standardQueue: QueueSummary = {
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
};

const fifoQueue: QueueSummary = {
  ...standardQueue,
  name: 'payments.fifo',
  url: 'https://sqs.us-east-1.amazonaws.com/000000000000/payments.fifo',
  arn: 'arn:aws:sqs:us-east-1:000000000000:payments.fifo',
  type: 'FIFO',
  messagesAvailable: 0,
  messagesInFlight: 0,
  contentBasedDeduplication: true,
};

function getRowOf(queueName: string): HTMLElement {
  const row = screen.getByRole('link', { name: queueName }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${queueName}`);
  }
  return row;
}

describe('QueueListPage', () => {
  describe('when the emulator has queues', () => {
    it('should render a row for each queue with its type and message counts', async () => {
      // Arrange
      mockApi({ [QUEUES_API_PATH]: { body: { queues: [standardQueue, fifoQueue] } } });

      // Act
      renderApp(QUEUES_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders' })).toBeInTheDocument();
      const standardRow = within(getRowOf('orders'));
      expect(standardRow.getByText('Standard')).toBeInTheDocument();
      expect(standardRow.getByText('7')).toBeInTheDocument();
      expect(standardRow.getByText('2')).toBeInTheDocument();
      expect(standardRow.getByText('Amazon SQS key (SSE-SQS)')).toBeInTheDocument();
    });

    it('should show a dash for content-based deduplication on Standard queues only', async () => {
      // Arrange
      mockApi({ [QUEUES_API_PATH]: { body: { queues: [standardQueue, fifoQueue] } } });

      // Act
      renderApp(QUEUES_PATH);

      // Assert
      await screen.findByRole('link', { name: 'orders' });
      expect(within(getRowOf('orders')).getByText('-')).toBeInTheDocument();
      expect(within(getRowOf('payments.fifo')).getByText('Enabled')).toBeInTheDocument();
    });
  });

  describe('actions', () => {
    it('should enable the row actions only when a queue is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [QUEUES_API_PATH]: { body: { queues: [standardQueue, fifoQueue] } } });
      renderApp(QUEUES_PATH);
      const editButton = await screen.findByRole('button', { name: 'Edit' });
      expect(editButton).toBeDisabled();

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Select orders' }));

      // Assert
      expect(editButton).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Send and receive messages' })).toBeEnabled();
    });

    it('should open the create queue form', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [QUEUES_API_PATH]: { body: { queues: [standardQueue] } } });
      renderApp(QUEUES_PATH);
      await screen.findByRole('link', { name: 'orders' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create queue' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Create queue' }),
      ).toBeInTheDocument();
    });

    it('should delete the selected queue after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [QUEUES_API_PATH]: { body: { queues: [standardQueue, fifoQueue] } },
        [`DELETE ${QUEUES_API_PATH}/orders`]: { status: 204 },
      });
      renderApp(QUEUES_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select orders' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete queue' }));

      // Act
      await user.type(dialog.getByPlaceholderText('confirm'), 'confirm');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Queue orders deleted successfully.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', `${QUEUES_API_PATH}/orders`)).toHaveLength(1);
    });
  });

  describe('when the emulator has no queues', () => {
    it('should show the empty state', async () => {
      // Arrange
      mockApi({ [QUEUES_API_PATH]: { body: { queues: [] } } });

      // Act
      renderApp(QUEUES_PATH);

      // Assert
      expect(await screen.findByText('No queues')).toBeInTheDocument();
    });
  });
});
