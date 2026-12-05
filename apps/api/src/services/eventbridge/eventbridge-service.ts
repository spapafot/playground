import { randomUUID } from 'node:crypto';
import {
  CreateEventBusCommand,
  DeleteEventBusCommand,
  DeleteRuleCommand,
  DescribeEventBusCommand,
  DescribeRuleCommand,
  DisableRuleCommand,
  EnableRuleCommand,
  type EventBridgeClient,
  type EventBus,
  ListEventBusesCommand,
  ListRulesCommand,
  ListTagsForResourceCommand,
  ListTargetsByRuleCommand,
  PutEventsCommand,
  type PutEventsResultEntry,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
  type Rule,
  type Tag,
  TagResourceCommand,
  type Target,
  TestEventPatternCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-eventbridge';
import {
  GetTopicAttributesCommand,
  SetTopicAttributesCommand,
  type SNSClient,
} from '@aws-sdk/client-sns';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  type SQSClient,
} from '@aws-sdk/client-sqs';

export const DEFAULT_EVENT_BUS_NAME = 'default';
export const TARGET_ID_PATTERN = /^[\w.-]{1,64}$/;
const TARGET_ID_PREFIX = 'Target';
const PAGE_SIZE = 100;
const FIFO_SUFFIX = '.fifo';
const POLICY_VERSION = '2012-10-17';
const EVENTS_SERVICE_PRINCIPAL = 'events.amazonaws.com';
const SAMPLE_EVENT_VERSION = '0';
const SAMPLE_EVENT_SOURCE = 'my.application';
const SAMPLE_EVENT_DETAIL_TYPE = 'MyDetailType';
const HTTP_BAD_REQUEST = 400;

export type RuleState = 'ENABLED' | 'DISABLED';
export type RuleType = 'Standard' | 'Scheduled';
export type TargetKind = 'sqs' | 'sns' | 'lambda' | 'events' | 'other';

export interface EventBusSummary {
  name: string;
  arn: string;
  description: string | null;
  createdAt: string | null;
  isDefault: boolean;
}

export interface EventBusDetail extends EventBusSummary {
  policy: string | null;
  tags: Record<string, string>;
}

export interface RuleSummary {
  name: string;
  arn: string;
  eventBusName: string;
  state: RuleState;
  type: RuleType;
  description: string | null;
  scheduleExpression: string | null;
  eventPattern: string | null;
  managedBy: string | null;
}

export interface RuleTarget {
  id: string;
  arn: string;
  kind: TargetKind;
  sqsMessageGroupId: string | null;
  roleArn: string | null;
}

export interface RuleDetail extends RuleSummary {
  roleArn: string | null;
  targets: RuleTarget[];
  tags: Record<string, string>;
}

export interface CreateEventBusInput {
  name: string;
  description?: string;
  tags?: Record<string, string>;
}

export interface RuleTargetInput {
  /** Kept when editing; generated for new targets. */
  id?: string;
  arn: string;
  sqsMessageGroupId?: string;
  roleArn?: string;
}

export interface RuleInput {
  description?: string;
  state: RuleState;
  eventPattern?: string;
  scheduleExpression?: string;
  targets: RuleTargetInput[];
  tags?: Record<string, string>;
}

export interface CreateRuleInput extends RuleInput {
  name: string;
}

export interface CreatedRule {
  arn: string;
  /** Set when the rule was created but its targets could not be added. */
  targetError: string | null;
}

export interface EventEntryInput {
  eventBusName: string;
  source: string;
  detailType: string;
  /** JSON text of the event detail. */
  detail: string;
  resources?: string[];
}

export interface EventEntryResult {
  eventId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface PutEventsResult {
  failedEntryCount: number;
  entries: EventEntryResult[];
}

export interface SampleEventDefaults {
  id: string;
  account: string;
  region: string;
  time: string;
}

/**
 * An error the SDK would raise for invalid input. toApiError maps it by name and status, so a
 * name such as ResourceAlreadyExistsException becomes a 409.
 */
export class EventBridgeRequestError extends Error {
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

interface PolicyStatement {
  Sid?: string;
  [field: string]: unknown;
}

interface PolicyDocument {
  Version?: string;
  Statement?: PolicyStatement[] | PolicyStatement;
  [field: string]: unknown;
}

function emptyToNull(value: string | undefined): string | null {
  return value ? value : null;
}

function tagsToRecord(tags: Tag[] | undefined): Record<string, string> {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

function recordToTags(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

export function isDefaultEventBus(name: string): boolean {
  return name === DEFAULT_EVENT_BUS_NAME;
}

export function toEventBusSummary(eventBus: EventBus): EventBusSummary {
  const name = eventBus.Name ?? '';
  return {
    name,
    arn: eventBus.Arn ?? '',
    description: emptyToNull(eventBus.Description),
    createdAt: eventBus.CreationTime?.toISOString() ?? null,
    isDefault: isDefaultEventBus(name),
  };
}

export function toRuleSummary(rule: Rule): RuleSummary {
  return {
    name: rule.Name ?? '',
    arn: rule.Arn ?? '',
    eventBusName: rule.EventBusName ?? DEFAULT_EVENT_BUS_NAME,
    // ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS also runs the rule
    state: rule.State === 'DISABLED' ? 'DISABLED' : 'ENABLED',
    type: rule.ScheduleExpression ? 'Scheduled' : 'Standard',
    description: emptyToNull(rule.Description),
    scheduleExpression: emptyToNull(rule.ScheduleExpression),
    eventPattern: emptyToNull(rule.EventPattern),
    managedBy: emptyToNull(rule.ManagedBy),
  };
}

/** The service segment of an ARN decides how the console labels and links a target. */
export function targetKindFromArn(arn: string): TargetKind {
  const service = arn.split(':')[2];
  switch (service) {
    case 'sqs':
    case 'sns':
    case 'lambda':
    case 'events':
      return service;
    default:
      return 'other';
  }
}

export function isFifoQueueArn(arn: string): boolean {
  return targetKindFromArn(arn) === 'sqs' && arn.endsWith(FIFO_SUFFIX);
}

export function toRuleTarget(target: Target): RuleTarget {
  const arn = target.Arn ?? '';
  return {
    id: target.Id ?? '',
    arn,
    kind: targetKindFromArn(arn),
    sqsMessageGroupId: target.SqsParameters?.MessageGroupId ?? null,
    roleArn: target.RoleArn ?? null,
  };
}

function toSdkTarget(target: RuleTargetInput & { id: string }): Target {
  return {
    Id: target.id,
    Arn: target.arn,
    RoleArn: target.roleArn,
    SqsParameters: target.sqsMessageGroupId
      ? { MessageGroupId: target.sqsMessageGroupId }
      : undefined,
  };
}

/** Keeps the IDs the caller sent and numbers the others Target1, Target2, ... without clashes. */
export function assignTargetIds(
  targets: RuleTargetInput[],
  reservedIds: Iterable<string> = [],
): Array<RuleTargetInput & { id: string }> {
  const usedIds = new Set<string>(reservedIds);
  for (const target of targets) {
    if (target.id) usedIds.add(target.id);
  }

  let nextNumber = 1;
  return targets.map((target) => {
    if (target.id) return { ...target, id: target.id };
    while (usedIds.has(`${TARGET_ID_PREFIX}${nextNumber}`)) nextNumber += 1;
    const id = `${TARGET_ID_PREFIX}${nextNumber}`;
    usedIds.add(id);
    return { ...target, id };
  });
}

function isSameTarget(current: RuleTarget, desired: RuleTargetInput): boolean {
  return (
    current.arn === desired.arn &&
    current.sqsMessageGroupId === (desired.sqsMessageGroupId ?? null) &&
    current.roleArn === (desired.roleArn ?? null)
  );
}

export interface TargetChanges {
  toPut: Array<RuleTargetInput & { id: string }>;
  toRemove: string[];
}

/** Works out which targets PutTargets must write and which IDs RemoveTargets must drop. */
export function diffTargets(current: RuleTarget[], desired: RuleTargetInput[]): TargetChanges {
  const currentById = new Map(current.map((target) => [target.id, target]));
  // New targets must not take the ID of a target that is about to be removed
  const withIds = assignTargetIds(desired, currentById.keys());
  const desiredIds = new Set(withIds.map((target) => target.id));

  return {
    toPut: withIds.filter((target) => {
      const existing = currentById.get(target.id);
      return !existing || !isSameTarget(existing, target);
    }),
    toRemove: current.map((target) => target.id).filter((id) => !desiredIds.has(id)),
  };
}

/**
 * TestEventPattern rejects events without the full envelope, so the fields the sample leaves
 * out are filled in, as the console does with its sample events.
 */
export function buildSampleEvent(
  partialEvent: Record<string, unknown>,
  defaults: SampleEventDefaults,
): Record<string, unknown> {
  return {
    version: SAMPLE_EVENT_VERSION,
    id: defaults.id,
    'detail-type': SAMPLE_EVENT_DETAIL_TYPE,
    source: SAMPLE_EVENT_SOURCE,
    account: defaults.account,
    time: defaults.time,
    region: defaults.region,
    resources: [],
    detail: {},
    ...partialEvent,
  };
}

function toEventEntryResult(entry: PutEventsResultEntry): EventEntryResult {
  return {
    eventId: entry.EventId ?? null,
    errorCode: entry.ErrorCode ?? null,
    errorMessage: entry.ErrorMessage ?? null,
  };
}

function parsePolicy(policyText: string | undefined): PolicyDocument {
  if (!policyText) return { Version: POLICY_VERSION, Statement: [] };
  return JSON.parse(policyText) as PolicyDocument;
}

function statementsOf(policy: PolicyDocument): PolicyStatement[] {
  if (!policy.Statement) return [];
  return Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
}

/** Adds the statement, replacing an earlier one with the same Sid. Returns null if unchanged. */
export function mergePolicyStatement(
  policyText: string | undefined,
  statement: PolicyStatement,
): string | null {
  const policy = parsePolicy(policyText);
  const statements = statementsOf(policy);
  const existing = statements.find((candidate) => candidate.Sid === statement.Sid);
  if (existing && JSON.stringify(existing) === JSON.stringify(statement)) return null;

  const otherStatements = statements.filter((candidate) => candidate.Sid !== statement.Sid);
  return JSON.stringify({
    ...policy,
    Version: policy.Version ?? POLICY_VERSION,
    Statement: [...otherStatements, statement],
  });
}

/** Matches the console's statement IDs; custom buses are named too so rules on two buses differ. */
export function permissionStatementId(
  eventBusName: string,
  ruleName: string,
  targetId: string,
): string {
  const busPart = isDefaultEventBus(eventBusName) ? '' : `${eventBusName}_`;
  return `AWSEvents_${busPart}${ruleName}_${targetId}`;
}

function eventsSendStatement(
  sid: string,
  action: string,
  resourceArn: string,
  ruleArn: string,
): PolicyStatement {
  return {
    Sid: sid,
    Effect: 'Allow',
    Principal: { Service: EVENTS_SERVICE_PRINCIPAL },
    Action: action,
    Resource: resourceArn,
    Condition: { ArnEquals: { 'aws:SourceArn': ruleArn } },
  };
}

function describeFailedTargets(
  failedEntries: Array<{ TargetId?: string; ErrorMessage?: string }>,
): string {
  return failedEntries
    .map((entry) => `${entry.TargetId ?? 'Target'}: ${entry.ErrorMessage ?? 'failed'}`)
    .join('; ');
}

export interface EventBridgeClients {
  eventbridge: () => EventBridgeClient;
  sqs: () => SQSClient;
  sns: () => SNSClient;
  /** Account and region fill in sample events for TestEventPattern. */
  getAccountId: () => Promise<string>;
  region: string;
}

export function createEventBridgeService(clients: EventBridgeClients) {
  const getClient = clients.eventbridge;

  // The EventBridge SDK ships no paginators, so every listing follows NextToken by hand
  async function listEventBuses(): Promise<EventBusSummary[]> {
    const eventBuses: EventBusSummary[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new ListEventBusesCommand({ Limit: PAGE_SIZE, NextToken: nextToken }),
      );
      eventBuses.push(...(page.EventBuses ?? []).map(toEventBusSummary));
      nextToken = page.NextToken;
    } while (nextToken);
    return eventBuses;
  }

  async function listRules(eventBusName: string): Promise<RuleSummary[]> {
    const rules: RuleSummary[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new ListRulesCommand({
          EventBusName: eventBusName,
          Limit: PAGE_SIZE,
          NextToken: nextToken,
        }),
      );
      rules.push(...(page.Rules ?? []).map(toRuleSummary));
      nextToken = page.NextToken;
    } while (nextToken);
    return rules;
  }

  async function listTargets(eventBusName: string, ruleName: string): Promise<RuleTarget[]> {
    const targets: RuleTarget[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new ListTargetsByRuleCommand({
          Rule: ruleName,
          EventBusName: eventBusName,
          Limit: PAGE_SIZE,
          NextToken: nextToken,
        }),
      );
      targets.push(...(page.Targets ?? []).map(toRuleTarget));
      nextToken = page.NextToken;
    } while (nextToken);
    return targets;
  }

  async function countAllRules(): Promise<number> {
    const eventBuses = await listEventBuses();
    const ruleLists = await Promise.all(eventBuses.map((eventBus) => listRules(eventBus.name)));
    return ruleLists.reduce((total, rules) => total + rules.length, 0);
  }

  async function getTags(resourceArn: string): Promise<Record<string, string>> {
    const response = await getClient().send(
      new ListTagsForResourceCommand({ ResourceARN: resourceArn }),
    );
    return tagsToRecord(response.Tags);
  }

  /** Replaces the resource's tags with the given set. */
  async function setTags(resourceArn: string, tags: Record<string, string>): Promise<void> {
    const currentTags = await getTags(resourceArn);
    const removedKeys = Object.keys(currentTags).filter((key) => !(key in tags));

    if (removedKeys.length > 0) {
      await getClient().send(
        new UntagResourceCommand({ ResourceARN: resourceArn, TagKeys: removedKeys }),
      );
    }
    if (Object.keys(tags).length > 0) {
      await getClient().send(
        new TagResourceCommand({ ResourceARN: resourceArn, Tags: recordToTags(tags) }),
      );
    }
  }

  async function describeEventBus(name: string) {
    return getClient().send(new DescribeEventBusCommand({ Name: name }));
  }

  async function getEventBus(name: string): Promise<EventBusDetail> {
    const eventBus = await describeEventBus(name);
    const summary = toEventBusSummary(eventBus);
    return {
      ...summary,
      policy: emptyToNull(eventBus.Policy),
      tags: await getTags(summary.arn),
    };
  }

  async function createEventBus(input: CreateEventBusInput): Promise<string> {
    const response = await getClient().send(
      new CreateEventBusCommand({
        Name: input.name,
        Description: input.description || undefined,
        Tags: input.tags ? recordToTags(input.tags) : undefined,
      }),
    );
    return response.EventBusArn ?? '';
  }

  async function deleteEventBus(name: string): Promise<void> {
    await getClient().send(new DeleteEventBusCommand({ Name: name }));
  }

  async function setEventBusTags(name: string, tags: Record<string, string>): Promise<void> {
    const eventBus = await describeEventBus(name);
    await setTags(eventBus.Arn ?? '', tags);
  }

  async function describeRule(eventBusName: string, ruleName: string) {
    return getClient().send(
      new DescribeRuleCommand({ Name: ruleName, EventBusName: eventBusName }),
    );
  }

  async function getRule(eventBusName: string, ruleName: string): Promise<RuleDetail> {
    const rule = await describeRule(eventBusName, ruleName);
    const summary = toRuleSummary(rule);
    const [targets, tags] = await Promise.all([
      listTargets(eventBusName, ruleName),
      getTags(summary.arn),
    ]);
    return { ...summary, roleArn: emptyToNull(rule.RoleArn), targets, tags };
  }

  async function ruleExists(eventBusName: string, ruleName: string): Promise<boolean> {
    try {
      await describeRule(eventBusName, ruleName);
      return true;
    } catch (error) {
      // A missing bus answers ResourceNotFoundException too; PutRule then reports it
      if (error instanceof Error && error.name === 'ResourceNotFoundException') return false;
      throw error;
    }
  }

  async function grantQueueAccess(queueArn: string, sid: string, ruleArn: string): Promise<void> {
    const [, , , , accountId, queueName] = queueArn.split(':');
    const { QueueUrl: queueUrl } = await clients
      .sqs()
      .send(new GetQueueUrlCommand({ QueueName: queueName, QueueOwnerAWSAccountId: accountId }));
    const attributes = await clients
      .sqs()
      .send(new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ['Policy'] }));
    const policy = mergePolicyStatement(
      attributes.Attributes?.Policy,
      eventsSendStatement(sid, 'sqs:SendMessage', queueArn, ruleArn),
    );
    if (policy === null) return;
    await clients
      .sqs()
      .send(new SetQueueAttributesCommand({ QueueUrl: queueUrl, Attributes: { Policy: policy } }));
  }

  async function grantTopicAccess(topicArn: string, sid: string, ruleArn: string): Promise<void> {
    const attributes = await clients
      .sns()
      .send(new GetTopicAttributesCommand({ TopicArn: topicArn }));
    const policy = mergePolicyStatement(
      attributes.Attributes?.Policy,
      eventsSendStatement(sid, 'sns:Publish', topicArn, ruleArn),
    );
    if (policy === null) return;
    await clients.sns().send(
      new SetTopicAttributesCommand({
        TopicArn: topicArn,
        AttributeName: 'Policy',
        AttributeValue: policy,
      }),
    );
  }

  /**
   * The emulator, like AWS, drops events for SQS and SNS targets whose resource policy does
   * not let EventBridge send to them. The console adds that statement when a target is
   * chosen, so Playground does the same.
   */
  async function grantTargetAccess(
    eventBusName: string,
    ruleName: string,
    ruleArn: string,
    targets: Array<RuleTargetInput & { id: string }>,
  ): Promise<void> {
    for (const target of targets) {
      const sid = permissionStatementId(eventBusName, ruleName, target.id);
      const kind = targetKindFromArn(target.arn);
      if (kind === 'sqs') await grantQueueAccess(target.arn, sid, ruleArn);
      if (kind === 'sns') await grantTopicAccess(target.arn, sid, ruleArn);
    }
  }

  async function putTargets(
    eventBusName: string,
    ruleName: string,
    ruleArn: string,
    targets: Array<RuleTargetInput & { id: string }>,
  ): Promise<void> {
    if (targets.length === 0) return;
    await grantTargetAccess(eventBusName, ruleName, ruleArn, targets);
    const response = await getClient().send(
      new PutTargetsCommand({
        Rule: ruleName,
        EventBusName: eventBusName,
        Targets: targets.map(toSdkTarget),
      }),
    );
    if (response.FailedEntryCount) {
      throw new EventBridgeRequestError(
        'PutTargetsFailed',
        describeFailedTargets(response.FailedEntries ?? []),
      );
    }
  }

  async function removeTargets(
    eventBusName: string,
    ruleName: string,
    targetIds: string[],
  ): Promise<void> {
    if (targetIds.length === 0) return;
    const response = await getClient().send(
      new RemoveTargetsCommand({ Rule: ruleName, EventBusName: eventBusName, Ids: targetIds }),
    );
    if (response.FailedEntryCount) {
      throw new EventBridgeRequestError(
        'RemoveTargetsFailed',
        describeFailedTargets(response.FailedEntries ?? []),
      );
    }
  }

  async function putRule(
    eventBusName: string,
    ruleName: string,
    input: RuleInput,
    tags?: Record<string, string>,
  ): Promise<string> {
    // PutRule replaces the whole rule, so every field is sent on updates too
    const response = await getClient().send(
      new PutRuleCommand({
        Name: ruleName,
        EventBusName: eventBusName,
        Description: input.description ?? '',
        State: input.state,
        EventPattern: input.eventPattern,
        ScheduleExpression: input.scheduleExpression,
        Tags: tags && Object.keys(tags).length > 0 ? recordToTags(tags) : undefined,
      }),
    );
    return response.RuleArn ?? '';
  }

  async function createRule(eventBusName: string, input: CreateRuleInput): Promise<CreatedRule> {
    // PutRule would silently overwrite an existing rule
    if (await ruleExists(eventBusName, input.name)) {
      throw new EventBridgeRequestError(
        'ResourceAlreadyExistsException',
        `Rule ${input.name} already exists on event bus ${eventBusName}.`,
      );
    }

    const arn = await putRule(eventBusName, input.name, input, input.tags);
    try {
      await putTargets(eventBusName, input.name, arn, assignTargetIds(input.targets));
      return { arn, targetError: null };
    } catch (error) {
      return { arn, targetError: error instanceof Error ? error.message : String(error) };
    }
  }

  async function updateRule(
    eventBusName: string,
    ruleName: string,
    input: RuleInput,
  ): Promise<string> {
    // Without this check PutRule would create the rule instead of failing
    await describeRule(eventBusName, ruleName);
    const arn = await putRule(eventBusName, ruleName, input);

    const changes = diffTargets(await listTargets(eventBusName, ruleName), input.targets);
    await removeTargets(eventBusName, ruleName, changes.toRemove);
    await putTargets(eventBusName, ruleName, arn, changes.toPut);
    if (input.tags) await setTags(arn, input.tags);
    return arn;
  }

  async function deleteRule(eventBusName: string, ruleName: string): Promise<void> {
    // The emulator refuses to delete a rule that still has targets
    const targets = await listTargets(eventBusName, ruleName);
    await removeTargets(
      eventBusName,
      ruleName,
      targets.map((target) => target.id),
    );
    await getClient().send(new DeleteRuleCommand({ Name: ruleName, EventBusName: eventBusName }));
  }

  async function enableRule(eventBusName: string, ruleName: string): Promise<void> {
    await getClient().send(new EnableRuleCommand({ Name: ruleName, EventBusName: eventBusName }));
  }

  async function disableRule(eventBusName: string, ruleName: string): Promise<void> {
    await getClient().send(new DisableRuleCommand({ Name: ruleName, EventBusName: eventBusName }));
  }

  async function setRuleTags(
    eventBusName: string,
    ruleName: string,
    tags: Record<string, string>,
  ): Promise<void> {
    const rule = await describeRule(eventBusName, ruleName);
    await setTags(rule.Arn ?? '', tags);
  }

  async function putEvents(entries: EventEntryInput[]): Promise<PutEventsResult> {
    const response = await getClient().send(
      new PutEventsCommand({
        Entries: entries.map((entry) => ({
          EventBusName: entry.eventBusName,
          Source: entry.source,
          DetailType: entry.detailType,
          Detail: entry.detail,
          Resources: entry.resources && entry.resources.length > 0 ? entry.resources : undefined,
        })),
      }),
    );
    return {
      failedEntryCount: response.FailedEntryCount ?? 0,
      entries: (response.Entries ?? []).map(toEventEntryResult),
    };
  }

  async function testEventPattern(
    eventPattern: string,
    partialEvent: Record<string, unknown>,
  ): Promise<boolean> {
    const event = buildSampleEvent(partialEvent, {
      id: randomUUID(),
      account: await clients.getAccountId(),
      region: clients.region,
      time: new Date().toISOString(),
    });
    const response = await getClient().send(
      new TestEventPatternCommand({ EventPattern: eventPattern, Event: JSON.stringify(event) }),
    );
    return response.Result ?? false;
  }

  return {
    listEventBuses,
    getEventBus,
    createEventBus,
    deleteEventBus,
    setEventBusTags,
    listRules,
    countAllRules,
    getRule,
    createRule,
    updateRule,
    deleteRule,
    enableRule,
    disableRule,
    setRuleTags,
    putEvents,
    testEventPattern,
  };
}

export type EventBridgeService = ReturnType<typeof createEventBridgeService>;
