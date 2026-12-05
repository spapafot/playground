import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../test/test-utils';
import { createQueueDetail } from '../sqs-test-data';

const CREATE_PATH = '/sqs/queues/create';
const QUEUES_API_PATH = '/api/sqs/queues';

interface CreateRequestBody {
  name: string;
  attributes: Record<string, string>;
  tags?: Record<string, string>;
}

function mockQueueApi(createResponse: MockApiResponse, createdQueueName = 'invoices') {
  return mockApi({
    [`GET ${QUEUES_API_PATH}`]: { body: { queues: [createQueueDetail({ name: 'orders-dlq' })] } },
    [`POST ${QUEUES_API_PATH}`]: createResponse,
    [`${QUEUES_API_PATH}/${createdQueueName}`]: {
      body: { queue: createQueueDetail({ name: createdQueueName }) },
    },
  });
}

async function findNameInput(): Promise<HTMLElement> {
  return screen.findByPlaceholderText(/^MyQueue/);
}

function clickCreate(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Create queue' }));
}

describe('CreateQueuePage', () => {
  it('should show the seven sections of the console form', async () => {
    // Arrange
    mockQueueApi({ status: 201, body: { name: 'invoices', url: 'https://example.test' } });

    // Act
    renderApp(CREATE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Create queue' })).toBeVisible();
    const sectionTitles = within(screen.getByRole('main'))
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(sectionTitles).toEqual([
      expect.stringContaining('Details'),
      expect.stringContaining('Configuration'),
      expect.stringContaining('Encryption'),
      expect.stringContaining('Access policy'),
      expect.stringContaining('Redrive allow policy - Optional'),
      expect.stringContaining('Dead-letter queue - Optional'),
      expect.stringContaining('Tags - Optional'),
    ]);
  });

  describe('validation', () => {
    it('should require a name and not call the API when it is missing', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockQueueApi({ status: 201, body: {} });
      renderApp(CREATE_PATH);
      await findNameInput();

      // Act
      await clickCreate(user);

      // Assert
      expect(await screen.findByText('Queue name is required.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', QUEUES_API_PATH)).toHaveLength(0);
    });

    it('should show the limit when a configuration value is out of range', async () => {
      // Arrange
      const user = userEvent.setup();
      mockQueueApi({ status: 201, body: {} });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'invoices');
      const waitTimeInput = screen.getByRole('spinbutton', { name: /Receive message wait time/ });

      // Act
      await user.clear(waitTimeInput);
      await user.type(waitTimeInput, '99');
      await clickCreate(user);

      // Assert
      const errorMessages = await screen.findAllByText('Should be between 0 and 20 seconds.');
      expect(errorMessages.length).toBeGreaterThan(1);
    });

    it('should require the .fifo suffix when FIFO is chosen', async () => {
      // Arrange
      const user = userEvent.setup();
      mockQueueApi({ status: 201, body: {} });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'invoices');

      // Act
      await user.click(screen.getByRole('radio', { name: /^FIFO/ }));
      await clickCreate(user);

      // Assert
      const nameErrors = await screen.findAllByText(/A FIFO queue name must end with the \.fifo/);
      expect(nameErrors.length).toBeGreaterThan(0);
    });
  });

  describe('access policy preview', () => {
    it('should update the read-only JSON with the queue name as it is typed', async () => {
      // Arrange
      const user = userEvent.setup();
      mockQueueApi({ status: 201, body: {} });
      renderApp(CREATE_PATH);

      // Act
      await user.type(await findNameInput(), 'invoices');

      // Assert
      const preview = screen.getByLabelText('Access policy JSON');
      expect(preview).toHaveTextContent(
        '"Resource": "arn:aws:sqs:us-east-1:000000000000:invoices"',
      );
      expect(preview).toHaveTextContent('"Sid": "__owner_statement"');
    });
  });

  describe('submitting', () => {
    it('should create a Standard queue with the default attributes', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockQueueApi({
        status: 201,
        body: { name: 'invoices', url: 'https://example.test/invoices' },
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'invoices');

      // Act
      await clickCreate(user);

      // Assert
      expect(await screen.findByText('Queue invoices created successfully.')).toBeInTheDocument();
      const [requestBody] = getRequestBodies(fetchMock, 'POST', QUEUES_API_PATH) as [
        CreateRequestBody,
      ];
      expect(requestBody.name).toBe('invoices');
      expect(requestBody.attributes).toMatchObject({
        VisibilityTimeout: '30',
        MessageRetentionPeriod: '345600',
        DelaySeconds: '0',
        MaximumMessageSize: '1048576',
        ReceiveMessageWaitTimeSeconds: '0',
        SqsManagedSseEnabled: 'true',
      });
      expect(requestBody.attributes).not.toHaveProperty('FifoQueue');
      expect(requestBody).not.toHaveProperty('tags');
      expect(JSON.parse(requestBody.attributes.Policy ?? '')).toMatchObject({
        Statement: [{ Resource: 'arn:aws:sqs:us-east-1:000000000000:invoices' }],
      });
    });

    it('should open the new queue after it is created', async () => {
      // Arrange
      const user = userEvent.setup();
      mockQueueApi({ status: 201, body: { name: 'invoices', url: 'https://example.test' } });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'invoices');

      // Act
      await clickCreate(user);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'invoices' })).toBeVisible();
    });

    it('should create a FIFO queue with content-based deduplication and tags', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockQueueApi(
        { status: 201, body: { name: 'invoices.fifo', url: 'https://example.test' } },
        'invoices.fifo',
      );
      renderApp(CREATE_PATH);
      await findNameInput();

      // Act
      await user.click(screen.getByRole('radio', { name: /^FIFO/ }));
      await user.type(await findNameInput(), 'invoices.fifo');
      await user.click(screen.getByRole('checkbox', { name: /content-based deduplication/i }));
      await user.click(screen.getByRole('button', { name: 'Add new tag' }));
      await user.type(screen.getByPlaceholderText('Enter key'), 'team');
      await user.type(screen.getByPlaceholderText('Enter value'), 'billing');
      await clickCreate(user);

      // Assert
      expect(
        await screen.findByText('Queue invoices.fifo created successfully.'),
      ).toBeInTheDocument();
      const [requestBody] = getRequestBodies(fetchMock, 'POST', QUEUES_API_PATH) as [
        CreateRequestBody,
      ];
      expect(requestBody.name).toBe('invoices.fifo');
      expect(requestBody.attributes).toMatchObject({
        FifoQueue: 'true',
        ContentBasedDeduplication: 'true',
      });
      expect(requestBody.tags).toEqual({ team: 'billing' });
    });

    it('should send the chosen dead-letter queue as a redrive policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockQueueApi({ status: 201, body: { name: 'invoices', url: 'x' } });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'invoices');
      const deadLetterGroup = screen.getByRole('radiogroup', {
        name: 'Set this queue to receive undeliverable messages.',
      });

      // Act
      await user.click(within(deadLetterGroup).getByRole('radio', { name: 'Enabled' }));
      await user.click(screen.getByRole('button', { name: /Choose queue/ }));
      await user.click(await screen.findByRole('option', { name: /orders-dlq/ }));
      await clickCreate(user);

      // Assert
      await screen.findByText('Queue invoices created successfully.');
      const [requestBody] = getRequestBodies(fetchMock, 'POST', QUEUES_API_PATH) as [
        CreateRequestBody,
      ];
      expect(JSON.parse(requestBody.attributes.RedrivePolicy ?? '')).toEqual({
        deadLetterTargetArn: 'arn:aws:sqs:us-east-1:000000000000:orders-dlq',
        maxReceiveCount: 10,
      });
    });

    it('should stay on the form and show the error when the API rejects the queue', async () => {
      // Arrange
      const user = userEvent.setup();
      mockQueueApi({
        status: 400,
        body: errorBody('QueueAlreadyExists', 'A queue already exists with the same name.'),
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'invoices');

      // Act
      await clickCreate(user);

      // Assert
      expect(
        await screen.findByText('A queue already exists with the same name.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Create queue' })).toBeVisible();
    });

    it('should say so when the emulator does not support the operation', async () => {
      // Arrange
      const user = userEvent.setup();
      mockQueueApi({
        status: 501,
        body: errorBody('UNSUPPORTED', 'CreateQueue is not implemented'),
      });
      renderApp(CREATE_PATH);
      await user.type(await findNameInput(), 'invoices');

      // Act
      await clickCreate(user);

      // Assert
      expect(await screen.findByText('Not supported by the emulator')).toBeInTheDocument();
    });
  });
});
