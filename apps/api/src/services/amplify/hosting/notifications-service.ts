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
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { type OnFailure, withReportedRollback } from '../../shared/reported-rollback.js';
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

export interface NotificationsChange {
  notifications: NotificationInput[];
  /**
   * The rows that the page was opened with. Only the rows that the user added or removed are
   * saved, so an email added elsewhere since then stays. Without it, the rows replace the
   * stored ones.
   */
  loaded?: { notifications: NotificationInput[] };
}

/** The emails that a save adds to and removes from one scope. */
interface ScopeChange {
  scope: string | null;
  added: string[];
  removed: string[];
}

interface Subscription {
  protocol: string;
  /** The address of an email subscription. */
  endpoint: string;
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

async function listSubscriptions(client: SNSClient, topicArn: string): Promise<Subscription[]> {
  const subscriptions: Subscription[] = [];
  for await (const page of paginateListSubscriptionsByTopic({ client }, { TopicArn: topicArn })) {
    for (const subscription of page.Subscriptions ?? []) {
      subscriptions.push({
        protocol: subscription.Protocol ?? '',
        endpoint: subscription.Endpoint ?? '',
        subscriptionArn: subscription.SubscriptionArn ?? '',
      });
    }
  }
  return subscriptions;
}

function isEmail(subscription: Subscription): boolean {
  return subscription.protocol === EMAIL_PROTOCOL;
}

async function createTopicWithEmails(
  client: SNSClient,
  name: string,
  emails: string[],
  onFailure: OnFailure,
): Promise<void> {
  const { TopicArn: topicArn = '' } = await client.send(new CreateTopicCommand({ Name: name }));
  onFailure(() => client.send(new DeleteTopicCommand({ TopicArn: topicArn })));
  for (const email of emails) await subscribeEmail(client, topicArn, email);
}

/** Answers the ARN of the subscription, which SNS otherwise hides until it is confirmed. */
async function subscribeEmail(client: SNSClient, topicArn: string, email: string) {
  const { SubscriptionArn: subscriptionArn } = await client.send(
    new SubscribeCommand({
      TopicArn: topicArn,
      Protocol: EMAIL_PROTOCOL,
      Endpoint: email,
      ReturnSubscriptionArn: true,
    }),
  );
  return subscriptionArn;
}

function assertRemovable(removed: Subscription[], kept: Subscription[]): void {
  const pending = removed.find((subscription) => isPending(subscription.subscriptionArn));
  const other = kept.find((subscription) => !isPending(subscription.subscriptionArn));
  if (!pending || !other) return;
  throw validationError(
    `SNS cannot remove ${pending.endpoint} while it is pending confirmation, and its topic also ` +
      `has the ${other.protocol} subscription ${other.endpoint}. Nothing was saved.`,
  );
}

interface ScopePlan {
  leaving: Subscription[];
  kept: Subscription[];
  /** The added emails that have no subscription yet. */
  joining: string[];
}

async function planScope(
  client: SNSClient,
  topicArn: string,
  { added, removed }: Pick<ScopeChange, 'added' | 'removed'>,
): Promise<ScopePlan> {
  const current = await listSubscriptions(client, topicArn);
  const removedKeys = new Set(removed.map(emailKey));
  const isLeaving = (subscription: Subscription) =>
    isEmail(subscription) && removedKeys.has(emailKey(subscription.endpoint));
  const subscribedKeys = new Set(
    current.filter(isEmail).map((subscription) => emailKey(subscription.endpoint)),
  );
  return {
    leaving: current.filter(isLeaving),
    kept: current.filter((subscription) => !isLeaving(subscription)),
    joining: added.filter((email) => !subscribedKeys.has(emailKey(email))),
  };
}

/** Adds and removes the emails of one scope. Every other subscription of its topic stays. */
async function saveScope(
  client: SNSClient,
  name: string,
  topicArn: string | undefined,
  change: Pick<ScopeChange, 'added' | 'removed'>,
  onFailure: OnFailure,
): Promise<void> {
  if (!topicArn) {
    if (change.added.length > 0) await createTopicWithEmails(client, name, change.added, onFailure);
    return;
  }
  const { leaving, kept, joining } = await planScope(client, topicArn, change);
  if (leaving.some((subscription) => isPending(subscription.subscriptionArn))) {
    // SNS refuses to unsubscribe a subscription that is pending confirmation (and the emulator
    // never confirms one), so the topic is replaced: deleting it removes every subscription
    await client.send(new DeleteTopicCommand({ TopicArn: topicArn }));
    const [keptEmails, leavingEmails] = [kept, leaving].map((subscriptions) =>
      subscriptions.map((subscription) => subscription.endpoint),
    ) as [string[], string[]];
    onFailure(
      () => createTopicWithEmails(client, name, [...keptEmails, ...leavingEmails], () => {}),
      `The topic ${name} is gone.`,
    );
    const emails = [...keptEmails, ...joining];
    if (emails.length > 0) await createTopicWithEmails(client, name, emails, onFailure);
    return;
  }
  for (const email of joining) {
    const subscriptionArn = await subscribeEmail(client, topicArn, email);
    onFailure(
      () => client.send(new UnsubscribeCommand({ SubscriptionArn: subscriptionArn })),
      `${email} was added.`,
    );
  }
  for (const { endpoint, subscriptionArn } of leaving) {
    await client.send(new UnsubscribeCommand({ SubscriptionArn: subscriptionArn }));
    onFailure(() => subscribeEmail(client, topicArn, endpoint), `${endpoint} was removed.`);
  }
  if (leaving.length > 0 && kept.length + joining.length === 0) {
    await client.send(new DeleteTopicCommand({ TopicArn: topicArn }));
  }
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
    for (const subscription of (await listSubscriptions(client, topicArn)).filter(isEmail)) {
      notifications.push({
        branch: scope,
        email: subscription.endpoint,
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

function emailsWithout(emails: string[], others: string[]): string[] {
  const otherKeys = new Set(others.map(emailKey));
  return emails.filter((email) => !otherKeys.has(emailKey(email)));
}

/** What the user changed: the difference between the rows of the form and the loaded ones. */
function scopeChanges(desired: NotificationInput[], loaded: NotificationInput[]): ScopeChange[] {
  const desiredByScope = groupEmailsByScope(desired);
  const loadedByScope = groupEmailsByScope(loaded);
  const scopes = new Set([...desiredByScope.keys(), ...loadedByScope.keys()]);
  return [...scopes]
    .map((scope) => {
      const wanted = desiredByScope.get(scope) ?? [];
      const opened = loadedByScope.get(scope) ?? [];
      return {
        scope,
        added: emailsWithout(wanted, opened),
        removed: emailsWithout(opened, wanted),
      };
    })
    .filter(({ added, removed }) => added.length + removed.length > 0);
}

/** A row that the user edited has to be stored still: an email removed elsewhere stays removed. */
function assertEditedRowsStored(changes: ScopeChange[], current: NotificationInput[]): void {
  const currentByScope = groupEmailsByScope(current);
  const hasAdded = changes.some(({ added }) => added.length > 0);
  const isOutdated = changes.some(
    ({ scope, removed }) => emailsWithout(removed, currentByScope.get(scope) ?? []).length > 0,
  );
  if (hasAdded && isOutdated) throw changedSinceOpenedError('The notifications');
}

/** The scopes that have an email once the changes are saved. */
function notifiedAfter(
  current: NotificationInput[],
  changes: ScopeChange[],
): ReadonlySet<string | null> {
  const emailsByScope = groupEmailsByScope(current);
  for (const { scope, added, removed } of changes) {
    const kept = emailsWithout(emailsByScope.get(scope) ?? [], removed);
    emailsByScope.set(scope, [...kept, ...added]);
  }
  return new Set(
    [...emailsByScope].filter(([, emails]) => emails.length > 0).map(([scope]) => scope),
  );
}

/**
 * Saves Manage notifications: the rows that the user added or removed. Each scope (all branches,
 * or one branch) has its own SNS topic with email subscriptions, and a branch's
 * enableNotification is on when any row covers it.
 */
export async function updateNotifications(
  context: AmplifyContext,
  appId: string,
  { notifications, loaded }: NotificationsChange,
): Promise<NotificationDto[]> {
  const branches = await listBranches(context, appId);
  const branchNames = new Set(branches.map((branch) => branch.branchName));
  const current = await getNotifications(context, appId);
  const changes = scopeChanges(notifications, loaded?.notifications ?? current);
  assertEditedRowsStored(changes, current);
  const unknown = changes.find(
    ({ scope, added }) => added.length > 0 && scope !== null && !branchNames.has(scope),
  );
  if (unknown) throw validationError(`The branch ${unknown.scope} does not exist.`);

  const client = context.sns();
  const topics = await listTopicArnsByName(client);
  const topicChanges = changes.map((change) => {
    const name = notificationTopicName(appId, change.scope);
    return { ...change, name, topicArn: topics.get(name) };
  });
  // Every topic is checked before the first write, so a refused save changes nothing
  for (const { topicArn, ...change } of topicChanges) {
    if (!topicArn) continue;
    const { leaving, kept } = await planScope(client, topicArn, change);
    assertRemovable(leaving, kept);
  }

  const notifiedScopes = notifiedAfter(current, changes);
  const changedScopes = new Set(changes.map((change) => change.scope));
  // A branch that no change is about keeps its setting
  const changedBranches = branches.filter(
    ({ branchName, enableNotification }) =>
      (changedScopes.has(null) || changedScopes.has(branchName)) &&
      enableNotification !== (notifiedScopes.has(null) || notifiedScopes.has(branchName)),
  );
  await withReportedRollback(
    'Reload the page to see the notifications that are stored now.',
    async (onFailure) => {
      for (const { name, topicArn, ...change } of topicChanges) {
        await saveScope(client, name, topicArn, change, onFailure);
      }
      for (const { branchName, enableNotification } of changedBranches) {
        const setNotification = (isEnabled: boolean) =>
          context
            .amplify()
            .send(new UpdateBranchCommand({ appId, branchName, enableNotification: isEnabled }));
        await setNotification(!enableNotification);
        onFailure(() => setNotification(enableNotification));
      }
    },
  );
  return getNotifications(context, appId);
}

/** For the delete of the app: its topics, except one that also feeds a queue or a function. */
export async function deleteNotificationTopics(
  context: AmplifyContext,
  appId: string,
): Promise<void> {
  const branches = await listBranches(context, appId);
  const client = context.sns();
  const topics = await listTopicArnsByName(client);
  for (const scope of [null, ...branches.map((branch) => branch.branchName)]) {
    const topicArn = topics.get(notificationTopicName(appId, scope));
    if (!topicArn || !(await listSubscriptions(client, topicArn)).every(isEmail)) continue;
    await client.send(new DeleteTopicCommand({ TopicArn: topicArn }));
  }
}
