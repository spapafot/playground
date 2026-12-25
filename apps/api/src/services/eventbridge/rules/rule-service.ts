import {
  DeleteRuleCommand,
  DescribeRuleCommand,
  DisableRuleCommand,
  EnableRuleCommand,
  ListRulesCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
  type Rule,
  type Target,
} from '@aws-sdk/client-eventbridge';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';
import type { TagsChange } from '../../shared/save-tags.js';
import { type OnFailure, withRollback } from '../../shared/with-rollback.js';
import { DEFAULT_EVENT_BUS_NAME, listEventBuses } from '../buses/bus-service.js';
import {
  emptyToNull,
  EventBridgeRequestError,
  getTags,
  PAGE_SIZE,
  recordToTags,
  setTags,
} from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import {
  type RuleTarget,
  type RuleTargetInput,
  type RuleTargetWithId,
  toRuleTarget,
  toSdkTarget,
} from './rule-target.js';
import { grantTargetAccess, revokeTargetAccess } from './target-access.js';
import { assignTargetIds, diffTargets, type TargetChanges } from './target-changes.js';

export type RuleState = 'ENABLED' | 'DISABLED';
export type RuleType = 'Standard' | 'Scheduled';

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

export interface RuleDetail extends RuleSummary {
  roleArn: string | null;
  targets: RuleTarget[];
  tags: Record<string, string>;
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

/** A rule as the page was opened with it. */
export interface LoadedRule extends RuleInput {
  targets: RuleTargetWithId[];
}

/** What PutRule sets. The console has one word for both kinds of enabled rules. */
type RuleSettings = Pick<RuleInput, 'description' | 'eventPattern' | 'scheduleExpression'> & {
  state?: Rule['State'];
};

export interface CreatedRule {
  arn: string;
  /** Set when the rule was created but its targets could not be added. */
  targetError: string | null;
}

// ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS also runs the rule
function toRuleState(state: Rule['State']): RuleState {
  return state === 'DISABLED' ? 'DISABLED' : 'ENABLED';
}

export function toRuleSummary(rule: Rule): RuleSummary {
  return {
    name: rule.Name ?? '',
    arn: rule.Arn ?? '',
    eventBusName: rule.EventBusName ?? DEFAULT_EVENT_BUS_NAME,
    state: toRuleState(rule.State),
    type: rule.ScheduleExpression ? 'Scheduled' : 'Standard',
    description: emptyToNull(rule.Description),
    scheduleExpression: emptyToNull(rule.ScheduleExpression),
    eventPattern: emptyToNull(rule.EventPattern),
    managedBy: emptyToNull(rule.ManagedBy),
  };
}

function describeFailedTargets(
  failedEntries: Array<{ TargetId?: string; ErrorMessage?: string }>,
): string {
  return failedEntries
    .map((entry) => `${entry.TargetId ?? 'Target'}: ${entry.ErrorMessage ?? 'failed'}`)
    .join('; ');
}

export async function listRules(
  context: EventBridgeContext,
  eventBusName: string,
): Promise<RuleSummary[]> {
  const rules: RuleSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.eventbridge().send(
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

async function listTargets(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
): Promise<Target[]> {
  const targets: Target[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.eventbridge().send(
      new ListTargetsByRuleCommand({
        Rule: ruleName,
        EventBusName: eventBusName,
        Limit: PAGE_SIZE,
        NextToken: nextToken,
      }),
    );
    targets.push(...(page.Targets ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return targets;
}

export async function countAllRules(context: EventBridgeContext): Promise<number> {
  const eventBuses = await listEventBuses(context);
  const ruleLists = await Promise.all(
    eventBuses.map((eventBus) => listRules(context, eventBus.name)),
  );
  return ruleLists.reduce((total, rules) => total + rules.length, 0);
}

async function describeRule(context: EventBridgeContext, eventBusName: string, ruleName: string) {
  return context
    .eventbridge()
    .send(new DescribeRuleCommand({ Name: ruleName, EventBusName: eventBusName }));
}

export async function getRule(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
): Promise<RuleDetail> {
  const rule = await describeRule(context, eventBusName, ruleName);
  const summary = toRuleSummary(rule);
  const [targets, tags] = await Promise.all([
    listTargets(context, eventBusName, ruleName),
    getTags(context, summary.arn),
  ]);
  return {
    ...summary,
    roleArn: emptyToNull(rule.RoleArn),
    targets: targets.map(toRuleTarget),
    tags,
  };
}

async function ruleExists(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
): Promise<boolean> {
  try {
    await describeRule(context, eventBusName, ruleName);
    return true;
  } catch (error) {
    // A missing bus answers ResourceNotFoundException too; PutRule then reports it
    if (error instanceof Error && error.name === 'ResourceNotFoundException') return false;
    throw error;
  }
}

async function putTargets(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  ruleArn: string,
  targets: Target[],
): Promise<void> {
  if (targets.length === 0) return;
  await grantTargetAccess(context, eventBusName, ruleName, ruleArn, targets);
  const response = await context.eventbridge().send(
    new PutTargetsCommand({
      Rule: ruleName,
      EventBusName: eventBusName,
      Targets: targets,
    }),
  );
  if (response.FailedEntryCount) {
    throw new EventBridgeRequestError(
      'PutTargetsFailed',
      describeFailedTargets(response.FailedEntries ?? []),
    );
  }
}

export async function removeTargets(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  targetIds: string[],
): Promise<void> {
  if (targetIds.length === 0) return;
  const response = await context
    .eventbridge()
    .send(new RemoveTargetsCommand({ Rule: ruleName, EventBusName: eventBusName, Ids: targetIds }));
  if (response.FailedEntryCount) {
    throw new EventBridgeRequestError(
      'RemoveTargetsFailed',
      describeFailedTargets(response.FailedEntries ?? []),
    );
  }
}

async function putRule(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  input: RuleSettings,
  extra: { tags?: Record<string, string>; roleArn?: string } = {},
): Promise<string> {
  const { tags, roleArn } = extra;
  // PutRule replaces the whole rule, so every field is sent on updates too
  const response = await context.eventbridge().send(
    new PutRuleCommand({
      Name: ruleName,
      EventBusName: eventBusName,
      Description: input.description ?? '',
      State: input.state,
      EventPattern: input.eventPattern,
      ScheduleExpression: input.scheduleExpression,
      RoleArn: roleArn,
      Tags: tags && Object.keys(tags).length > 0 ? recordToTags(tags) : undefined,
    }),
  );
  return response.RuleArn ?? '';
}

export async function createRule(
  context: EventBridgeContext,
  eventBusName: string,
  input: CreateRuleInput,
): Promise<CreatedRule> {
  // PutRule would silently overwrite an existing rule
  if (await ruleExists(context, eventBusName, input.name)) {
    throw new EventBridgeRequestError(
      'ResourceAlreadyExistsException',
      `Rule ${input.name} already exists on event bus ${eventBusName}.`,
    );
  }

  const arn = await putRule(context, eventBusName, input.name, input, { tags: input.tags });
  const targets = assignTargetIds(input.targets).map(toSdkTarget);
  try {
    await putTargets(context, eventBusName, input.name, arn, targets);
    return { arn, targetError: null };
  } catch (error) {
    // The rule is kept, without targets, so the statements that let them in go too
    await revokeTargetAccess(context, eventBusName, input.name, targets);
    return { arn, targetError: error instanceof Error ? error.message : String(error) };
  }
}

function restoreRule(
  context: EventBridgeContext,
  eventBusName: string,
  { Name, Description = '', State, EventPattern, ScheduleExpression, RoleArn }: Rule,
): Promise<unknown> {
  return context.eventbridge().send(
    new PutRuleCommand({
      Name,
      EventBusName: eventBusName,
      Description,
      State,
      EventPattern,
      ScheduleExpression,
      RoleArn,
    }),
  );
}

/**
 * Undoes a change of targets that stopped halfway. The steps run newest first: the new targets
 * go before the old ones return, as a rule has room for five.
 */
function restoreTargetsOnFailure(
  context: EventBridgeContext,
  eventBusName: string,
  rule: Rule,
  currentTargets: Target[],
  changes: TargetChanges,
  onFailure: OnFailure,
): void {
  const ruleName = rule.Name ?? '';
  const currentIds = new Set(currentTargets.map(({ Id }) => Id));
  const putIds = changes.toPut.map(({ Id = '' }) => Id);
  const touchedIds = new Set([...changes.toRemove, ...putIds]);
  const touchedTargets = currentTargets.filter(({ Id = '' }) => touchedIds.has(Id));
  onFailure(() => putTargets(context, eventBusName, ruleName, rule.Arn ?? '', touchedTargets));
  onFailure(() => revokeTargetAccess(context, eventBusName, ruleName, changes.toPut));
  onFailure(() =>
    removeTargets(
      context,
      eventBusName,
      ruleName,
      putIds.filter((id) => !currentIds.has(id)),
    ),
  );
}

function ruleSettings({
  description,
  state,
  eventPattern,
  scheduleExpression,
}: RuleInput): RuleSettings {
  return { description, state, eventPattern, scheduleExpression };
}

/**
 * The edits since `loaded` on top of the stored rule, as PutRule replaces all of it. A rule with
 * both a pattern and a schedule keeps the one that the form doesn't show.
 */
function mergeRuleSettings(current: Rule, edited: RuleInput, loaded?: RuleInput): RuleSettings {
  const stored: RuleSettings = {
    description: current.Description,
    state: toRuleState(current.State),
    eventPattern: current.EventPattern,
    scheduleExpression: current.ScheduleExpression,
  };
  const edit = {
    current: stored,
    edited: ruleSettings(edited),
    loaded: loaded && ruleSettings(loaded),
  };
  assertNotChangedByBoth(`The event pattern of ${current.Name}`, edit, ['eventPattern']);
  const merged = mergeEdit(stored, edit.edited, edit.loaded);
  return { ...merged, state: merged.state === stored.state ? current.State : merged.state };
}

/**
 * Saves what changed since `loaded` in the rule, its targets and its tags. Without `loaded`, the
 * edited rule replaces the stored one. When a step fails, the rule is as it was before.
 */
export async function updateRule(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  edited: RuleInput,
  loaded?: LoadedRule,
): Promise<string> {
  // Without this check PutRule would create the rule instead of failing
  const current: Rule = {
    ...(await describeRule(context, eventBusName, ruleName)),
    Name: ruleName,
  };
  const currentTargets = await listTargets(context, eventBusName, ruleName);
  const settings = mergeRuleSettings(current, edited, loaded);
  const changes = diffTargets(currentTargets, edited.targets, loaded?.targets);

  return withRollback(async (onFailure) => {
    const arn = await putRule(context, eventBusName, ruleName, settings, {
      roleArn: current.RoleArn,
    });
    onFailure(() => restoreRule(context, eventBusName, current));

    // Registered first: a call that fails can have changed some of the targets
    restoreTargetsOnFailure(context, eventBusName, current, currentTargets, changes, onFailure);
    await removeTargets(context, eventBusName, ruleName, changes.toRemove);
    await putTargets(context, eventBusName, ruleName, arn, changes.toPut);
    if (edited.tags) await setTags(context, arn, { tags: edited.tags, loaded: loaded?.tags });
    return arn;
  });
}

/** Adds a target to a rule and leaves its others as they are. Answers the target's ID. */
export async function addRuleTarget(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  target: RuleTargetInput,
): Promise<string> {
  const { Arn: ruleArn = '' } = await describeRule(context, eventBusName, ruleName);
  const currentIds = (await listTargets(context, eventBusName, ruleName)).map(({ Id = '' }) => Id);
  const newTargets = assignTargetIds([target], currentIds);
  await putTargets(context, eventBusName, ruleName, ruleArn, newTargets.map(toSdkTarget));
  return newTargets[0]?.id ?? '';
}

export async function deleteRule(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
): Promise<void> {
  // The emulator refuses to delete a rule that still has targets
  const targets = await listTargets(context, eventBusName, ruleName);
  await removeTargets(
    context,
    eventBusName,
    ruleName,
    targets.map((target) => target.Id ?? ''),
  );
  await context
    .eventbridge()
    .send(new DeleteRuleCommand({ Name: ruleName, EventBusName: eventBusName }));
}

export async function enableRule(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
): Promise<void> {
  await context
    .eventbridge()
    .send(new EnableRuleCommand({ Name: ruleName, EventBusName: eventBusName }));
}

export async function disableRule(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
): Promise<void> {
  await context
    .eventbridge()
    .send(new DisableRuleCommand({ Name: ruleName, EventBusName: eventBusName }));
}

export async function setRuleTags(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  change: TagsChange,
): Promise<void> {
  const rule = await describeRule(context, eventBusName, ruleName);
  await setTags(context, rule.Arn ?? '', change);
}
