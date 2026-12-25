import {
  AmplifyClient,
  ListBranchesCommand,
  UpdateBranchCommand,
  type Branch,
} from '@aws-sdk/client-amplify';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  ListSubscriptionsByTopicCommand,
  ListTopicsCommand,
  SNSClient,
  SubscribeCommand,
  UnsubscribeCommand,
} from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import { notificationTopicName, type NotificationDto } from './notifications-service.js';
import { createHostingRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const TOPIC_ARN_PREFIX = 'arn:aws:sns:us-east-1:000000000000:';
const ALL_TOPIC = `${TOPIC_ARN_PREFIX}amplify-${APP_ID}`;
const MAIN_TOPIC = `${TOPIC_ARN_PREFIX}amplify-${APP_ID}_main`;
const amplifyMock = mockClient(AmplifyClient);
const snsMock = mockClient(SNSClient);

interface Body {
  notifications?: NotificationDto[];
  error?: { code: string; message: string };
}

function call(method: string, body?: unknown) {
  return callRoute<Body>(
    createTestApp(createHostingRoutes),
    `/apps/${APP_ID}/notifications`,
    method,
    body,
  );
}

function givenBranches(branches: Partial<Branch>[]) {
  amplifyMock.on(ListBranchesCommand).resolves({ branches: branches as never });
}

type Subscription = [endpoint: string, subscriptionArn: string, protocol?: string];

function givenTopics(subscriptionsByTopic: Record<string, Subscription[]>) {
  snsMock.on(ListTopicsCommand).resolves({
    Topics: [
      { TopicArn: `${TOPIC_ARN_PREFIX}unrelated` },
      ...Object.keys(subscriptionsByTopic).map((topicArn) => ({ TopicArn: topicArn })),
    ],
  });
  for (const [topicArn, subscriptions] of Object.entries(subscriptionsByTopic)) {
    snsMock.on(ListSubscriptionsByTopicCommand, { TopicArn: topicArn }).resolves({
      Subscriptions: subscriptions.map(([endpoint, subscriptionArn, protocol = 'email']) => ({
        Protocol: protocol,
        Endpoint: endpoint,
        SubscriptionArn: subscriptionArn,
      })),
    });
  }
}

function snsInputs<Input>(command: new (input: Input) => unknown) {
  return snsMock
    .commandCalls(command as never)
    .map((call) => (call.args[0] as { input: Input }).input);
}

function subscribeInput(topicArn: string, email: string) {
  return { TopicArn: topicArn, Protocol: 'email', Endpoint: email, ReturnSubscriptionArn: true };
}

beforeEach(() => {
  amplifyMock.reset();
  snsMock.reset();
  amplifyMock.on(UpdateBranchCommand).resolves({});
  snsMock.on(CreateTopicCommand).callsFake((input: { Name: string }) => ({
    TopicArn: `${TOPIC_ARN_PREFIX}${input.Name}`,
  }));
  snsMock.on(SubscribeCommand).resolves({ SubscriptionArn: 'pending confirmation' });
  snsMock.on(DeleteTopicCommand).resolves({});
  snsMock.on(UnsubscribeCommand).resolves({});
});

describe('notificationTopicName', () => {
  it('should name the all branches topic after the app', () => {
    expect(notificationTopicName(APP_ID, null)).toBe(`amplify-${APP_ID}`);
  });

  it('should keep a branch name that is a valid topic name part', () => {
    expect(notificationTopicName(APP_ID, 'release_1-x')).toBe(`amplify-${APP_ID}_release_1-x`);
  });

  it('should give two branches that read alike different topics', () => {
    const slash = notificationTopicName(APP_ID, 'feature/x');
    const dot = notificationTopicName(APP_ID, 'feature.x');

    expect(slash).toMatch(new RegExp(`^amplify-${APP_ID}_feature-x-[0-9a-f]{8}$`));
    expect(dot).not.toBe(slash);
  });
});

describe('Amplify build notification routes', () => {
  describe('GET /apps/:appId/notifications', () => {
    it('should list the email subscriptions of each scope with their status', async () => {
      // Arrange
      givenBranches([{ branchName: 'main' }, { branchName: 'dev' }]);
      givenTopics({
        [ALL_TOPIC]: [['all@example.com', 'PendingConfirmation']],
        [MAIN_TOPIC]: [['main@example.com', `${MAIN_TOPIC}:abc`]],
      });

      // Act
      const { status, body } = await call('GET');

      // Assert
      expect(status).toBe(200);
      expect(body?.notifications).toEqual([
        { branch: null, email: 'all@example.com', status: 'Pending confirmation' },
        { branch: 'main', email: 'main@example.com', status: 'Confirmed' },
      ]);
    });
  });

  describe('PUT /apps/:appId/notifications', () => {
    it('should create a topic per scope, subscribe emails and enable notifications', async () => {
      // Arrange
      givenBranches([
        { branchName: 'main', enableNotification: false },
        { branchName: 'dev', enableNotification: false },
      ]);
      givenTopics({});

      // Act
      const { status } = await call('PUT', {
        notifications: [
          { branch: 'main', email: 'a@example.com' },
          { branch: 'main', email: 'A@example.com' },
          { branch: 'main', email: 'a&b@example.com' },
        ],
      });

      // Assert
      expect(status).toBe(200);
      expect(snsInputs(CreateTopicCommand)).toEqual([{ Name: `amplify-${APP_ID}_main` }]);
      expect(snsInputs(SubscribeCommand)).toEqual([
        subscribeInput(MAIN_TOPIC, 'a@example.com'),
        subscribeInput(MAIN_TOPIC, 'a&b@example.com'),
      ]);
      expect(amplifyMock.commandCalls(UpdateBranchCommand).map((c) => c.args[0].input)).toEqual([
        { appId: APP_ID, branchName: 'main', enableNotification: true },
      ]);
    });

    it('should replace the topic when a pending subscription is removed', async () => {
      // Arrange
      givenBranches([{ branchName: 'main', enableNotification: true }]);
      givenTopics({
        [ALL_TOPIC]: [
          ['keep@example.com', 'PendingConfirmation'],
          ['drop@example.com', 'PendingConfirmation'],
        ],
      });

      // Act
      await call('PUT', { notifications: [{ branch: null, email: 'keep@example.com' }] });

      // Assert
      expect(snsInputs(DeleteTopicCommand)).toEqual([{ TopicArn: ALL_TOPIC }]);
      expect(snsInputs(CreateTopicCommand)).toEqual([{ Name: `amplify-${APP_ID}` }]);
      expect(snsInputs(SubscribeCommand)).toEqual([subscribeInput(ALL_TOPIC, 'keep@example.com')]);
      expect(snsInputs(UnsubscribeCommand)).toEqual([]);
    });

    it('should unsubscribe a confirmed subscription and keep the topic', async () => {
      // Arrange
      givenBranches([{ branchName: 'main', enableNotification: true }]);
      givenTopics({
        [MAIN_TOPIC]: [
          ['keep@example.com', 'PendingConfirmation'],
          ['drop@example.com', `${MAIN_TOPIC}:sub-1`],
        ],
      });

      // Act
      await call('PUT', {
        notifications: [
          { branch: 'main', email: 'keep@example.com' },
          { branch: 'main', email: 'new@example.com' },
        ],
      });

      // Assert
      expect(snsInputs(UnsubscribeCommand)).toEqual([{ SubscriptionArn: `${MAIN_TOPIC}:sub-1` }]);
      expect(snsInputs(DeleteTopicCommand)).toEqual([]);
      expect(snsInputs(SubscribeCommand)).toEqual([subscribeInput(MAIN_TOPIC, 'new@example.com')]);
    });

    it('should delete the topics left without emails and turn notifications off', async () => {
      // Arrange
      givenBranches([{ branchName: 'main', enableNotification: true }]);
      givenTopics({
        [ALL_TOPIC]: [['all@example.com', 'PendingConfirmation']],
        [MAIN_TOPIC]: [['main@example.com', 'PendingConfirmation']],
      });

      // Act
      await call('PUT', { notifications: [] });

      // Assert
      expect(snsInputs(DeleteTopicCommand)).toEqual([
        { TopicArn: ALL_TOPIC },
        { TopicArn: MAIN_TOPIC },
      ]);
      expect(amplifyMock.commandCalls(UpdateBranchCommand).map((c) => c.args[0].input)).toEqual([
        { appId: APP_ID, branchName: 'main', enableNotification: false },
      ]);
    });

    it('should leave emails and scopes alone that the user did not change', async () => {
      // Arrange: since the page was opened, two emails and the dev topic were added
      givenBranches([
        { branchName: 'main', enableNotification: true },
        { branchName: 'dev', enableNotification: false },
      ]);
      const devTopic = `${TOPIC_ARN_PREFIX}amplify-${APP_ID}_dev`;
      givenTopics({
        [MAIN_TOPIC]: [
          ['drop@example.com', `${MAIN_TOPIC}:sub-1`],
          ['elsewhere@example.com', `${MAIN_TOPIC}:sub-2`],
        ],
        [devTopic]: [['dev@example.com', `${devTopic}:sub-3`]],
      });
      const loaded = { notifications: [{ branch: 'main', email: 'drop@example.com' }] };

      // Act
      const { status } = await call('PUT', {
        notifications: [{ branch: 'main', email: 'new@example.com' }],
        loaded,
      });

      // Assert
      expect(status).toBe(200);
      expect(snsInputs(UnsubscribeCommand)).toEqual([{ SubscriptionArn: `${MAIN_TOPIC}:sub-1` }]);
      expect(snsInputs(SubscribeCommand)).toEqual([subscribeInput(MAIN_TOPIC, 'new@example.com')]);
      expect(snsInputs(DeleteTopicCommand)).toEqual([]);
      expect(amplifyMock.commandCalls(UpdateBranchCommand)).toHaveLength(0);
    });

    it('should refuse another branch for an email that was removed elsewhere', async () => {
      // Arrange
      givenBranches([
        { branchName: 'main', enableNotification: true },
        { branchName: 'dev', enableNotification: false },
      ]);
      givenTopics({ [MAIN_TOPIC]: [['other@example.com', `${MAIN_TOPIC}:sub-1`]] });

      // Act
      const { status } = await call('PUT', {
        notifications: [{ branch: 'dev', email: 'gone@example.com' }],
        loaded: { notifications: [{ branch: 'main', email: 'gone@example.com' }] },
      });

      // Assert
      expect(status).toBe(409);
      expect(snsInputs(SubscribeCommand)).toEqual([]);
    });

    it('should keep a topic whose last email goes but which feeds a queue', async () => {
      // Arrange
      givenBranches([{ branchName: 'main', enableNotification: true }]);
      givenTopics({
        [MAIN_TOPIC]: [
          ['main@example.com', `${MAIN_TOPIC}:sub-1`],
          ['arn:aws:sqs:us-east-1:000000000000:builds', `${MAIN_TOPIC}:sub-2`, 'sqs'],
        ],
      });

      // Act
      const { status } = await call('PUT', { notifications: [] });

      // Assert
      expect(status).toBe(200);
      expect(snsInputs(UnsubscribeCommand)).toEqual([{ SubscriptionArn: `${MAIN_TOPIC}:sub-1` }]);
      expect(snsInputs(DeleteTopicCommand)).toEqual([]);
    });

    it('should refuse to replace a topic that feeds a queue for a pending email', async () => {
      // Arrange
      givenBranches([{ branchName: 'main', enableNotification: true }]);
      givenTopics({
        [MAIN_TOPIC]: [
          ['main@example.com', 'PendingConfirmation'],
          ['arn:aws:sqs:us-east-1:000000000000:builds', `${MAIN_TOPIC}:sub-2`, 'sqs'],
        ],
      });

      // Act
      const { status, body } = await call('PUT', {
        notifications: [{ branch: null, email: 'all@example.com' }],
      });

      // Assert
      expect(status).toBe(400);
      expect(body?.error?.message).toContain('main@example.com while it is pending confirmation');
      expect(snsInputs(DeleteTopicCommand)).toEqual([]);
      expect(snsInputs(CreateTopicCommand)).toEqual([]);
    });

    it('should bring the old emails back when the new topic cannot be made', async () => {
      // Arrange
      givenBranches([{ branchName: 'main', enableNotification: true }]);
      givenTopics({
        [MAIN_TOPIC]: [
          ['keep@example.com', 'PendingConfirmation'],
          ['drop@example.com', 'PendingConfirmation'],
        ],
      });
      snsMock
        .on(CreateTopicCommand)
        .rejectsOnce(new Error('Too many requests'))
        .resolves({ TopicArn: MAIN_TOPIC });

      // Act
      const { status } = await call('PUT', {
        notifications: [{ branch: 'main', email: 'keep@example.com' }],
      });

      // Assert
      expect(status).toBe(500);
      expect(snsInputs(SubscribeCommand)).toEqual([
        subscribeInput(MAIN_TOPIC, 'keep@example.com'),
        subscribeInput(MAIN_TOPIC, 'drop@example.com'),
      ]);
      expect(amplifyMock.commandCalls(UpdateBranchCommand)).toHaveLength(0);
    });

    it('should pass a stored row that the form would refuse', async () => {
      // Arrange
      givenBranches([{ branchName: 'main', enableNotification: true }]);
      givenTopics({ [MAIN_TOPIC]: [['ops@localhost', 'PendingConfirmation']] });
      const stored = { branch: 'main', email: 'ops@localhost' };

      // Act
      const { status } = await call('PUT', {
        notifications: [stored, { branch: 'main', email: 'new@example.com' }],
        loaded: { notifications: [stored] },
      });

      // Assert
      expect(status).toBe(200);
      expect(snsInputs(SubscribeCommand)).toEqual([subscribeInput(MAIN_TOPIC, 'new@example.com')]);
    });

    it('should refuse a branch that does not exist', async () => {
      givenBranches([{ branchName: 'main' }]);
      givenTopics({});

      const { status, body } = await call('PUT', {
        notifications: [{ branch: 'nope', email: 'a@example.com' }],
      });

      expect(status).toBe(400);
      expect(body?.error?.message).toBe('The branch nope does not exist.');
      expect(snsMock.commandCalls(CreateTopicCommand)).toHaveLength(0);
    });

    it('should refuse an email address that is not valid', async () => {
      const { status, body } = await call('PUT', {
        notifications: [{ branch: null, email: 'not-an-email' }],
      });

      expect(status).toBe(400);
      expect(body?.error?.message).toContain('Enter a valid email address.');
    });
  });
});
