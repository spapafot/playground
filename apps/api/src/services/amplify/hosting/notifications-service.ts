import { createHash } from 'node:crypto';
import { UpdateBranchCommand } from '@aws-sdk/client-amplify';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  paginateListSubscriptionsByTopic,
  paginateListTopics,
  SubscribeCommand,
  UnsubscribeCommand,
  type SNSClient,
} from '@aws-sdk/client-sns';
import type { AmplifyContext } from '../amplify-context.js';
import { listBranches } from '../amplify-service.js';
import { validationError } from './request-errors.js';

const TOPIC_PREFIX = 'amplify-';
const EMAIL_PROTOCOL = 'email';
const PENDING_SUBSCRIPTION_ARN = 'pendingconfirmation';
// SNS topic names hold letters, digits, "-" and "_", up to 256 characters; "amplify-<app id>_"
// takes at most 29 of them
const TOPIC_SAFE_NAME = /^[A-Za-z0-9_-]{1,200}$/;
const TOPIC_UNSAFE_CHARACTERS = /[^A-Za-z0-9_-]/g;
const MAX_READABLE_SUFFIX_LENGTH = 190;
const NAME_HASH_LENGTH = 8;

export type NotificationStatus = 'Pending confirmation' | 'Confirmed';

/** One row of the Build notifications table. */
export interface NotificationDto {
  /** The branch the email is notified about; null for "All branches". */
  branch: string | null;
  email: string;
  status: NotificationStatus;
}

export interface NotificationInput {
  branch: string | null;
  email: string;
}

interface EmailSubscription {
  email: string;
  subscriptionArn: string;
}

/**
 * The SNS topic that holds the emails notified about one branch, or about every branch for null.
 * The scope is in the name because SNS hides a pending subscription's ARN, so its attributes (a
 * filter policy, for example) cannot be read back. A branch name that is not a valid topic name
 * part is made one and gets a hash, so two branches never share a topic.
 */
export function notificationTopicName(appId: string, branchName: string | null): string {
  if (branchName === null) return `${TOPIC_PREFIX}${appId}`;
  if (TOPIC_SAFE_NAME.test(branchName)) return `${TOPIC_PREFIX}${appId}_${branchName}`;
  const readable = branchName
    .replace(TOPIC_UNSAFE_CHARACTERS, '-')
    .slice(0, MAX_READABLE_SUFFIX_LENGTH);
  const hash = createHash('sha256').update(branchName).digest('hex').slice(0, NAME_HASH_LENGTH);
  return `${TOPIC_PREFIX}${appId}_${readable}-${hash}`;
}

function isPending(subscriptionArn: string): boolean {
  return subscriptionArn.replace(/\s/g, '').toLowerCase() === PENDING_SUBSCRIPTION_ARN;
}

function emailKey(email: string): string {
  return email.toLowerCase();
}

async function listTopicArnsByName(client: SNSClient): Promise<Map<string, string>> {
  const topics = new Map<string, string>();
  for await (const page of paginateListTopics({ client }, {})) {
    for (const topic of page.Topics ?? []) {
      const arn = topic.TopicArn ?? '';
      topics.set(arn.slice(arn.lastIndexOf(':') + 1), arn);
    }
  }
  return topics;
}

async function listEmailSubscriptions(
  client: SNSClient,
  topicArn: string,
): Promise<EmailSubscription[]> {
  const subscriptions: EmailSubscription[] = [];
  for await (const page of paginateListSubscriptionsByTopic({ client }, { TopicArn: topicArn })) {
    for (const subscription of page.Subscriptions ?? []) {
      if (subscription.Protocol !== EMAIL_PROTOCOL) continue;
      subscriptions.push({
        email: subscription.Endpoint ?? '',
        subscriptionArn: subscription.SubscriptionArn ?? '',
      });
    }
  }
  return subscriptions;
}

async function createTopicWithEmails(
  client: SNSClient,
  name: string,
  emails: string[],
): Promise<void> {
  const { TopicArn: topicArn } = await client.send(new CreateTopicCommand({ Name: name }));
  await subscribeEmails(client, topicArn ?? '', emails);
}

async function subscribeEmails(client: SNSClient, topicArn: string, emails: string[]) {
  for (const email of emails) {
    await client.send(
      new SubscribeCommand({ TopicArn: topicArn, Protocol: EMAIL_PROTOCOL, Endpoint: email }),
    );
  }
}

/** Makes the topic's email subscriptions match the wanted emails. */
async function syncTopic(
  client: SNSClient,
  name: string,
  topicArn: string | undefined,
  wanted: string[],
): Promise<void> {
  if (!topicArn) {
    if (wanted.length > 0) await createTopicWithEmails(client, name, wanted);
    return;
  }
  if (wanted.length === 0) {
    await client.send(new DeleteTopicCommand({ TopicArn: topicArn }));
    return;
  }
  const current = await listEmailSubscriptions(client, topicArn);
  const wantedKeys = new Set(wanted.map(emailKey));
  const currentKeys = new Set(current.map((subscription) => emailKey(subscription.email)));
  const removed = current.filter((subscription) => !wantedKeys.has(emailKey(subscription.email)));
  const added = wanted.filter((email) => !currentKeys.has(emailKey(email)));

  if (removed.some((subscription) => isPending(subscription.subscriptionArn))) {
    // SNS refuses to unsubscribe a subscription that is pending confirmation (and the emulator
    // never confirms one), so the topic is replaced: deleting it removes every subscription
    await client.send(new DeleteTopicCommand({ TopicArn: topicArn }));
    await createTopicWithEmails(client, name, wanted);
    return;
  }
  for (const subscription of removed) {
    await client.send(new UnsubscribeCommand({ SubscriptionArn: subscription.subscriptionArn }));
  }
  await subscribeEmails(client, topicArn, added);
}

export async function getNotifications(
  context: AmplifyContext,
  appId: string,
): Promise<NotificationDto[]> {
  const branches = await listBranches(context, appId);
  const client = context.sns();
  const topics = await listTopicArnsByName(client);
  const scopes = [null, ...branches.map((branch) => branch.branchName)];
  const notifications: NotificationDto[] = [];
  for (const scope of scopes) {
    const topicArn = topics.get(notificationTopicName(appId, scope));
    if (!topicArn) continue;
    for (const subscription of await listEmailSubscriptions(client, topicArn)) {
      notifications.push({
        branch: scope,
        email: subscription.email,
        status: isPending(subscription.subscriptionArn) ? 'Pending confirmation' : 'Confirmed',
      });
    }
  }
  return notifications;
}

function groupEmailsByScope(inputs: NotificationInput[]): Map<string | null, string[]> {
  const emailsByScope = new Map<string | null, Map<string, string>>();
  for (const input of inputs) {
    const emails = emailsByScope.get(input.branch) ?? new Map<string, string>();
    if (!emails.has(emailKey(input.email))) emails.set(emailKey(input.email), input.email);
    emailsByScope.set(input.branch, emails);
  }
  return new Map([...emailsByScope].map(([scope, emails]) => [scope, [...emails.values()]]));
}

/**
 * Saves Manage notifications: the full list of rows. Each scope (all branches, or one branch)
 * has its own SNS topic with email subscriptions, and a branch's enableNotification is on when
 * any row covers it.
 */
export async function updateNotifications(
  context: AmplifyContext,
  appId: string,
  inputs: NotificationInput[],
): Promise<NotificationDto[]> {
  const branches = await listBranches(context, appId);
  const branchNames = new Set(branches.map((branch) => branch.branchName));
  const unknown = inputs.find((input) => input.branch !== null && !branchNames.has(input.branch));
  if (unknown) throw validationError(`The branch ${unknown.branch} does not exist.`);

  const emailsByScope = groupEmailsByScope(inputs);
  const client = context.sns();
  const topics = await listTopicArnsByName(client);
  for (const scope of [null, ...branchNames]) {
    const name = notificationTopicName(appId, scope);
    await syncTopic(client, name, topics.get(name), emailsByScope.get(scope) ?? []);
  }

  const notifiesAllBranches = emailsByScope.has(null);
  for (const branch of branches) {
    const enableNotification = notifiesAllBranches || emailsByScope.has(branch.branchName);
    if (branch.enableNotification === enableNotification) continue;
    await context
      .amplify()
      .send(new UpdateBranchCommand({ appId, branchName: branch.branchName, enableNotification }));
  }
  return getNotifications(context, appId);
}
