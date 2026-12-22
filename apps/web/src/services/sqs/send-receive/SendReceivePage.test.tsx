import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { QueueDetail, ReceivedMessage } from '../../../api/types';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createQueueDetail, createReceivedMessage } from '../sqs-test-data';

const MAX_MESSAGE_COUNT = 10;

function pagePath(queueName: string): string {
  return `/sqs/queues/${queueName}/send-receive`;
}

function apiPath(queueName: string, suffix = ''): string {
  return `/api/sqs/queues/${queueName}${suffix}`;
}

interface MockOptions {
  queue?: QueueDetail;
  receivedMessages?: ReceivedMessage[];
}

function mockSendReceiveApi({ queue = createQueueDetail(), receivedMessages = [] }: MockOptions) {
  return mockApi({
    [apiPath(queue.name)]: { body: { queue } },
    [`POST ${apiPath(queue.name, '/messages')}`]: {
      status: 201,
      body: { messageId: 'sent-message-id' },
    },
    [`POST ${apiPath(queue.name, '/receive')}`]: { body: { messages: receivedMessages } },
    [`DELETE ${apiPath(queue.name, '/messages')}`]: { status: 204 },
  });
}

function createMessages(count: number): ReceivedMessage[] {
  return Array.from({ length: count }, (_unused, index) => createReceivedMessage(index + 1));
}

function getPollButton(): HTMLElement {
  // The empty state repeats the button; the first one is in the container header.
  const [headerButton] = screen.getAllByRole('button', { name: 'Poll for messages' });
  if (!headerButton) {
    throw new Error('Poll for messages button not found');
  }
  return headerButton;
}

describe('SendReceivePage', () => {
  describe('sending a message', () => {
    it('should send the body and confirm with the message ID', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSendReceiveApi({});
      renderApp(pagePath('orders'));
      await user.type(await screen.findByPlaceholderText('Enter message'), 'hello queue');

      // Act
      await user.click(screen.getByRole('button', { name: 'Send message' }));

      // Assert
      expect(
        await screen.findByText('Your message has been sent and is ready to be received.'),
      ).toBeInTheDocument();
      expect(screen.getByText('Message ID: sent-message-id')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', apiPath('orders', '/messages'))).toEqual([
        { body: 'hello queue' },
      ]);
    });

    it('should show the Info link of the message attributes', async () => {
      // Arrange
      mockSendReceiveApi({});

      // Act
      renderApp(pagePath('orders'));

      // Assert
      expect(
        await screen.findByRole('button', { name: 'Info: Message attributes' }),
      ).toBeInTheDocument();
    });

    it('should require a message body', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSendReceiveApi({});
      renderApp(pagePath('orders'));
      await screen.findByPlaceholderText('Enter message');

      // Act
      await user.click(screen.getByRole('button', { name: 'Send message' }));

      // Assert
      expect(await screen.findByText('Message body is required.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', apiPath('orders', '/messages'))).toHaveLength(0);
    });

    it('should send the delivery delay in seconds and the message attributes', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSendReceiveApi({});
      renderApp(pagePath('orders'));
      await user.type(await screen.findByPlaceholderText('Enter message'), 'delayed');
      const delayInput = screen.getByRole('spinbutton', { name: /Delivery delay/ });

      // Act
      await user.clear(delayInput);
      await user.type(delayInput, '15');
      await user.click(screen.getByRole('button', { name: /^Message attributes/ }));
      await user.click(screen.getByRole('button', { name: 'Add new attribute' }));
      await user.type(screen.getByPlaceholderText('Enter name'), 'source');
      await user.type(screen.getByPlaceholderText('Enter value'), 'checkout');
      await user.click(screen.getByRole('button', { name: 'Send message' }));

      // Assert
      await screen.findByText('Message ID: sent-message-id');
      expect(getRequestBodies(fetchMock, 'POST', apiPath('orders', '/messages'))).toEqual([
        {
          body: 'delayed',
          delaySeconds: 15,
          attributes: { source: { dataType: 'String', stringValue: 'checkout' } },
        },
      ]);
    });

    describe('when the queue is FIFO', () => {
      const fifoQueue = createQueueDetail({
        name: 'events.fifo',
        type: 'FIFO',
        contentBasedDeduplication: false,
      });

      it('should require a message group ID and a deduplication ID', async () => {
        // Arrange
        const user = userEvent.setup();
        mockSendReceiveApi({ queue: fifoQueue });
        renderApp(pagePath('events.fifo'));
        await user.type(await screen.findByPlaceholderText('Enter message'), 'ordered');

        // Act
        await user.click(screen.getByRole('button', { name: 'Send message' }));

        // Assert
        expect(
          await screen.findByText('Message group ID is required for FIFO queues.'),
        ).toBeInTheDocument();
        expect(
          screen.getByText(
            'Message deduplication ID is required when content-based deduplication is off.',
          ),
        ).toBeInTheDocument();
      });

      it('should send the group and deduplication IDs without a delivery delay', async () => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = mockSendReceiveApi({ queue: fifoQueue });
        renderApp(pagePath('events.fifo'));
        await user.type(await screen.findByPlaceholderText('Enter message'), 'ordered');

        // Act
        await user.type(screen.getByRole('textbox', { name: /Message group ID/ }), 'group-1');
        await user.type(
          screen.getByRole('textbox', { name: /Message deduplication ID/ }),
          'dedup-1',
        );
        await user.click(screen.getByRole('button', { name: 'Send message' }));

        // Assert
        await screen.findByText('Message ID: sent-message-id');
        expect(
          screen.queryByRole('spinbutton', { name: /Delivery delay/ }),
        ).not.toBeInTheDocument();
        expect(getRequestBodies(fetchMock, 'POST', apiPath('events.fifo', '/messages'))).toEqual([
          { body: 'ordered', messageGroupId: 'group-1', messageDeduplicationId: 'dedup-1' },
        ]);
      });

      it('should hide the deduplication ID when content-based deduplication is on', async () => {
        // Arrange
        mockSendReceiveApi({ queue: { ...fifoQueue, contentBasedDeduplication: true } });

        // Act
        renderApp(pagePath('events.fifo'));

        // Assert
        await screen.findByPlaceholderText('Enter message');
        expect(
          screen.queryByRole('textbox', { name: /Message deduplication ID/ }),
        ).not.toBeInTheDocument();
      });
    });
  });

  describe('receiving messages', () => {
    it('should show the default poll settings and an empty message list', async () => {
      // Arrange
      mockSendReceiveApi({ queue: createQueueDetail({ messagesAvailable: 4 }) });

      // Act
      renderApp(pagePath('orders'));

      // Assert
      expect(await screen.findByText('No messages')).toBeInTheDocument();
      expect(screen.getByText('To view messages in the queue, poll for messages.')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Stop polling' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'View details' })).toBeDisabled();
      expect(screen.getByText('0.0 receives/second')).toBeInTheDocument();
    });

    it('should list the received messages and finish at the maximum message count', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSendReceiveApi({ receivedMessages: createMessages(MAX_MESSAGE_COUNT) });
      renderApp(pagePath('orders'));
      await screen.findByText('No messages');

      // Act
      await user.click(getPollButton());

      // Assert
      expect(await screen.findByText('message-1')).toBeInTheDocument();
      expect(screen.getByText('message-10')).toBeInTheDocument();
      expect(screen.getAllByText('11 bytes').length).toBeGreaterThan(0);
      expect(screen.getByText(`(${MAX_MESSAGE_COUNT})`)).toBeInTheDocument();
      await waitFor(() => expect(getPollButton()).toBeEnabled());
      expect(getRequestBodies(fetchMock, 'POST', apiPath('orders', '/receive'))).toEqual([
        { maxMessages: MAX_MESSAGE_COUNT, waitTimeSeconds: 1 },
      ]);
    });

    it('should keep polling until Stop polling is clicked', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSendReceiveApi({ receivedMessages: createMessages(2) });
      renderApp(pagePath('orders'));
      await screen.findByText('No messages');
      await user.click(getPollButton());
      await screen.findByText('message-1');
      const stopButton = screen.getByRole('button', { name: 'Stop polling' });
      expect(stopButton).toBeEnabled();

      // Act
      await user.click(stopButton);

      // Assert
      await waitFor(() => expect(getPollButton()).toBeEnabled());
      expect(screen.getByRole('button', { name: 'Stop polling' })).toBeDisabled();
      expect(screen.getByText('message-2')).toBeInTheDocument();
    });

    it('should show the body, attributes and details of a message', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSendReceiveApi({ receivedMessages: createMessages(MAX_MESSAGE_COUNT) });
      renderApp(pagePath('orders'));
      await screen.findByText('No messages');
      await user.click(getPollButton());

      // Act
      await user.click(await screen.findByText('message-3'));

      // Assert
      const dialog = within(await screen.findByRole('dialog', { name: 'Message: message-3' }));
      expect(dialog.getByLabelText('Message body')).toHaveTextContent('{"order":3}');
      await user.click(dialog.getByRole('tab', { name: 'Attributes' }));
      expect(await dialog.findByText('checkout')).toBeInTheDocument();
      await user.click(dialog.getByRole('tab', { name: 'Details' }));
      expect(await dialog.findByText('md5-3')).toBeInTheDocument();
      expect(dialog.getByText('MD5 of message body')).toBeInTheDocument();
    });

    it('should delete the selected messages by receipt handle after confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSendReceiveApi({ receivedMessages: createMessages(MAX_MESSAGE_COUNT) });
      renderApp(pagePath('orders'));
      await screen.findByText('No messages');
      await user.click(getPollButton());
      await user.click(await screen.findByRole('checkbox', { name: 'Select message message-2' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete messages' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('1 message deleted.')).toBeInTheDocument();
      expect(screen.queryByText('message-2')).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', apiPath('orders', '/messages'))).toEqual([
        { receiptHandle: 'receipt-2' },
      ]);
    });

    it('should apply new poll settings from the Edit poll settings dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSendReceiveApi({ receivedMessages: createMessages(3) });
      renderApp(pagePath('orders'));
      await screen.findByText('No messages');
      await user.click(screen.getByRole('button', { name: 'Edit poll settings' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit poll settings' }));
      const maxMessagesInput = dialog.getByRole('spinbutton', { name: /Maximum message count/ });

      // Act
      await user.clear(maxMessagesInput);
      await user.type(maxMessagesInput, '3');
      await user.click(dialog.getByRole('button', { name: 'Save' }));
      await user.click(getPollButton());

      // Assert
      await screen.findByText('message-3');
      await waitFor(() => expect(getPollButton()).toBeEnabled());
      expect(getRequestBodies(fetchMock, 'POST', apiPath('orders', '/receive'))).toEqual([
        { maxMessages: 3, waitTimeSeconds: 1 },
      ]);
    });
  });
});
