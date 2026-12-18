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
import { createTopicDetail, topicApiUrl, topicArnFor } from '../sns-test-data';

const CREATE_PATH = '/sns/topics/create';
const TOPICS_API_PATH = '/api/sns/topics';

interface CreateRequestBody {
  name: string;
  attributes?: Record<string, string>;
  tags?: Record<string, string>;
}

function mockTopicApi(createdTopicName: string, createResponse?: MockApiResponse) {
  const arn = topicArnFor(createdTopicName);
  return mockApi({
    [`POST ${TOPICS_API_PATH}`]: createResponse ?? { status: 201, body: { arn } },
    [topicApiUrl(arn)]: { body: { topic: createTopicDetail({ name: createdTopicName }) } },
    [`${topicApiUrl(arn)}/subscriptions`]: { body: { subscriptions: [] } },
  });
}

function setupUser() {
  return userEvent.setup();
}

async function findNameInput(): Promise<HTMLElement> {
  return screen.findByPlaceholderText('MyTopic');
}

function clickCreate(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  return user.click(screen.getByRole('button', { name: 'Create topic' }));
}

function expandSection(user: ReturnType<typeof userEvent.setup>, name: RegExp): Promise<void> {
  return user.click(screen.getByRole('button', { name }));
}

describe('CreateTopicPage', () => {
  it('should show the Standard sections with FIFO selected on load', async () => {
    // Arrange
    mockTopicApi('alerts');

    // Act
    renderApp(CREATE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Create topic' })).toBeVisible();
    expect(screen.getByRole('radio', { name: /^FIFO \(first-in, first-out\)/ })).toBeChecked();
    expect(screen.getByText('.fifo')).toBeInTheDocument();
    const sectionTitles = within(screen.getByRole('main'))
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(sectionTitles).toEqual([
      'Details',
      expect.stringContaining('Encryption - optional'),
      expect.stringContaining('Access policy - optional'),
      expect.stringContaining('Archive policy - optional'),
      expect.stringContaining('Message delivery status logging - optional'),
      expect.stringContaining('Tags - optional'),
      expect.stringContaining('Active tracing - optional'),
    ]);
  });

  it('should send the FIFO name with its suffix and the FIFO settings', async () => {
    // Arrange
    const user = setupUser();
    const fetchMock = mockTopicApi('orders.fifo');
    renderApp(CREATE_PATH);
    await user.type(await findNameInput(), 'orders');
    await user.click(screen.getByRole('radio', { name: /^Topic scope/ }));
    await user.click(screen.getByRole('checkbox', { name: /Turn on message deduplication/ }));

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Topic orders.fifo created successfully.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', TOPICS_API_PATH) as CreateRequestBody[];
    expect(body).toEqual({
      name: 'orders.fifo',
      attributes: {
        FifoTopic: 'true',
        FifoThroughputScope: 'Topic',
        ContentBasedDeduplication: 'true',
      },
    });
  });

  it('should send the display name, encryption, tags and active tracing of a Standard topic', async () => {
    // Arrange
    const user = setupUser();
    const fetchMock = mockTopicApi('alerts');
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /^Standard/ }));
    await user.type(await findNameInput(), 'alerts');
    await user.type(screen.getByPlaceholderText('My Topic'), 'Alerts');
    await expandSection(user, /Encryption - optional/);
    await user.click(screen.getByRole('checkbox', { name: 'Enable encryption' }));
    await expandSection(user, /Tags - optional/);
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'ops');
    await expandSection(user, /Active tracing - optional/);
    await user.click(screen.getByRole('radio', { name: /^Use active tracing/ }));

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Topic alerts created successfully.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', TOPICS_API_PATH) as CreateRequestBody[];
    expect(body).toEqual({
      name: 'alerts',
      attributes: {
        DisplayName: 'Alerts',
        KmsMasterKeyId: 'alias/aws/sns',
        TracingConfig: 'Active',
      },
      tags: { team: 'ops' },
    });
  });

  it('should send a custom delivery policy for a Standard topic', async () => {
    // Arrange
    const user = setupUser();
    const fetchMock = mockTopicApi('alerts');
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /^Standard/ }));
    await user.type(await findNameInput(), 'alerts');
    await expandSection(user, /Delivery policy \(HTTP\/S\) - optional/);
    await user.click(screen.getByRole('checkbox', { name: 'Use the default delivery policy' }));
    const retriesInput = screen.getByRole('spinbutton', { name: 'Number of retries' });
    await user.clear(retriesInput);
    await user.type(retriesInput, '8');

    // Act
    await clickCreate(user);

    // Assert
    await screen.findByText('Topic alerts created successfully.');
    const [body] = getRequestBodies(fetchMock, 'POST', TOPICS_API_PATH) as CreateRequestBody[];
    expect(JSON.parse(body?.attributes?.DeliveryPolicy ?? '')).toMatchObject({
      http: { defaultHealthyRetryPolicy: { numRetries: 8, minDelayTarget: 20 } },
    });
  });

  it('should update the access policy preview with the topic name as it is typed', async () => {
    // Arrange
    const user = setupUser();
    mockTopicApi('alerts');
    renderApp(CREATE_PATH);

    // Act
    await user.type(await findNameInput(), 'payments');

    // Assert
    const preview = screen.getByLabelText('Access policy JSON preview');
    expect(preview).toHaveTextContent(
      '"Resource": "arn:aws:sns:us-east-1:000000000000:payments.fifo"',
    );
  });

  it('should not call the API when the name is empty', async () => {
    // Arrange
    const user = setupUser();
    const fetchMock = mockTopicApi('alerts');
    renderApp(CREATE_PATH);
    await findNameInput();

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Topic name is required.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TOPICS_API_PATH)).toHaveLength(0);
  });

  it('should report a name that is already in use', async () => {
    // Arrange
    const user = setupUser();
    mockTopicApi('alerts', {
      status: 409,
      body: errorBody('ResourceAlreadyExistsException', 'A topic named alerts already exists.'),
    });
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /^Standard/ }));
    await user.type(await findNameInput(), 'alerts');

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Failed to create topic')).toBeVisible();
    expect(screen.getByText('A topic named alerts already exists.')).toBeVisible();
  });

  it('should create the logging roles first and send their ARNs for the chosen protocols', async () => {
    // Arrange
    const user = setupUser();
    const roles = {
      successRoleArn: 'arn:aws:iam::000000000000:role/SNSSuccessFeedback',
      failureRoleArn: 'arn:aws:iam::000000000000:role/SNSFailureFeedback',
    };
    const arn = topicArnFor('alerts');
    const fetchMock = mockApi({
      'POST /api/sns/delivery-logging-roles': { status: 201, body: { roles } },
      [`POST ${TOPICS_API_PATH}`]: { status: 201, body: { arn } },
      [topicApiUrl(arn)]: { body: { topic: createTopicDetail({ name: 'alerts' }) } },
      [`${topicApiUrl(arn)}/subscriptions`]: { body: { subscriptions: [] } },
    });
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /^Standard/ }));
    await user.type(await findNameInput(), 'alerts');
    await expandSection(user, /^Message delivery status logging/);
    await user.click(screen.getByRole('checkbox', { name: /^Amazon SQS/ }));
    await user.click(screen.getByRole('checkbox', { name: /^HTTP\/S/ }));
    const sampleRate = screen.getByLabelText('Success sample rate');
    await user.clear(sampleRate);
    await user.type(sampleRate, '25');

    // Act
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Topic alerts created successfully.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', TOPICS_API_PATH) as CreateRequestBody[];
    expect(body?.attributes).toEqual({
      SQSSuccessFeedbackRoleArn: roles.successRoleArn,
      SQSSuccessFeedbackSampleRate: '25',
      SQSFailureFeedbackRoleArn: roles.failureRoleArn,
      HTTPSuccessFeedbackRoleArn: roles.successRoleArn,
      HTTPSuccessFeedbackSampleRate: '25',
      HTTPFailureFeedbackRoleArn: roles.failureRoleArn,
    });
  });

  it('should refuse an archive retention over a year and send a valid one', async () => {
    // Arrange
    const user = setupUser();
    const fetchMock = mockTopicApi('orders.fifo');
    renderApp(CREATE_PATH);
    await user.type(await findNameInput(), 'orders');
    await expandSection(user, /^Archive policy/);
    await user.click(screen.getByRole('checkbox', { name: /^Archive policy/ }));
    const retention = screen.getByLabelText('Retention period (days)');
    await user.clear(retention);
    await user.type(retention, '366');

    // Act
    await clickCreate(user);
    const error = await screen.findByText('Keep messages from 1 to 365 days.');
    expect(error).toBeInTheDocument();
    await user.clear(retention);
    await user.type(retention, '7');
    await clickCreate(user);

    // Assert
    expect(await screen.findByText('Topic orders.fifo created successfully.')).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', TOPICS_API_PATH) as CreateRequestBody[];
    expect(body?.attributes?.ArchivePolicy).toBe('{"MessageRetentionPeriod":7}');
  });
});
