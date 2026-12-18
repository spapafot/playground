import {
  DescribeRuleCommand,
  ListEventBusesCommand,
  ListRuleNamesByTargetCommand,
  ListRulesCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
} from '@aws-sdk/client-eventbridge';
import { z } from 'zod';
import { apiError, isJson } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  connectWithPermission,
  revokePermissions,
  targetResourceName,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 'events.amazonaws.com';
const DEFAULT_BUS = 'default';
const RULE_ARN_PATTERN = /^arn:aws:events:[a-z0-9-]+:\d{12}:rule\/(?:([^/]+)\/)?([^/]+)$/;
const RULE_NAME_PATTERN = /^[.\-_A-Za-z0-9]{1,64}$/;
const SCHEDULE_PATTERN = /^(rate|cron)\(.+\)$/;
const MAX_DESCRIPTION_LENGTH = 512;

const newRuleSchema = z
  .object({
    name: z.string().regex(RULE_NAME_PATTERN, 'Use letters, digits, ".", "-" and "_"'),
    description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
    eventPattern: z.string().refine(isJson, 'The event pattern must be valid JSON').optional(),
    scheduleExpression: z.string().regex(SCHEDULE_PATTERN, 'Use rate(...) or cron(...)').optional(),
  })
  .refine(
    ({ eventPattern, scheduleExpression }) =>
      (eventPattern === undefined) !== (scheduleExpression === undefined),
    'Give an event pattern or a schedule expression',
  );

export const eventBridgeTriggerSchema = z.object({
  source: z.literal('eventbridge'),
  rule: z.union([
    z.object({ ruleArn: z.string().regex(RULE_ARN_PATTERN) }),
    z.object({ newRule: newRuleSchema }),
  ]),
});

type EventBridgeTriggerInput = z.infer<typeof eventBridgeTriggerSchema>;

export interface EventBridgeTrigger extends TriggerFields<'eventbridge'> {
  ruleName: string;
  eventBusName: string;
  targetId: string;
  state: string | null;
  description: string | null;
  eventPattern: string | null;
  scheduleExpression: string | null;
}

async function listBusNames(context: LambdaContext): Promise<string[]> {
  const { EventBuses: buses = [] } = await context
    .eventBridge()
    .send(new ListEventBusesCommand({}));
  return buses.map(({ Name: name = '' }) => name);
}

async function listRuleTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  eventBusName: string,
  ruleName: string,
): Promise<EventBridgeTrigger[]> {
  const client = context.eventBridge();
  const [rule, { Targets: targets = [] }] = await Promise.all([
    client.send(new DescribeRuleCommand({ EventBusName: eventBusName, Name: ruleName })),
    client.send(new ListTargetsByRuleCommand({ EventBusName: eventBusName, Rule: ruleName })),
  ]);
  return targets
    .filter(({ Arn: arn }) => arn === target.functionArn)
    .map(({ Id: targetId = '' }) => ({
      id: `eventbridge:${eventBusName}/${ruleName}/${targetId}`,
      source: 'eventbridge',
      sourceArn: rule.Arn ?? '',
      ruleName,
      eventBusName,
      targetId,
      state: rule.State ?? null,
      description: rule.Description || null,
      eventPattern: rule.EventPattern ?? null,
      scheduleExpression: rule.ScheduleExpression ?? null,
    }));
}

/** EventBridge finds the rules of a target itself, whatever the function's policy says. */
export async function listEventBridgeTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<EventBridgeTrigger[]> {
  const busNames = await listBusNames(context);
  const triggers = await Promise.all(
    busNames.map(async (eventBusName) => {
      const { RuleNames: ruleNames = [] } = await context.eventBridge().send(
        new ListRuleNamesByTargetCommand({
          TargetArn: target.functionArn,
          EventBusName: eventBusName,
        }),
      );
      return Promise.all(
        ruleNames.map((ruleName) => listRuleTriggers(context, target, eventBusName, ruleName)),
      );
    }),
  );
  return triggers.flat(2);
}

/** The rules of every event bus, for the "Existing rules" picker. */
export async function listRuleOptions(
  context: LambdaContext,
): Promise<{ arn: string; name: string }[]> {
  const busNames = await listBusNames(context);
  const rules = await Promise.all(
    busNames.map(async (eventBusName) => {
      const response = await context
        .eventBridge()
        .send(new ListRulesCommand({ EventBusName: eventBusName }));
      return (response.Rules ?? []).map(({ Arn: arn = '', Name: name = '' }) => ({
        arn,
        name: eventBusName === DEFAULT_BUS ? name : `${eventBusName}/${name}`,
      }));
    }),
  );
  return rules.flat();
}

interface RuleReference {
  ruleArn: string;
  eventBusName: string;
  ruleName: string;
}

async function createRule(
  context: LambdaContext,
  { name, description, ...trigger }: z.infer<typeof newRuleSchema>,
): Promise<RuleReference> {
  // PutRule silently replaces a rule of the same name
  const { Rules: existing = [] } = await context
    .eventBridge()
    .send(new ListRulesCommand({ NamePrefix: name }));
  if (existing.some((rule) => rule.Name === name)) {
    throw apiError(
      'ResourceAlreadyExistsException',
      409,
      `Rule ${name} already exists. Choose it under "Existing rules" or use another name.`,
    );
  }
  const { RuleArn: ruleArn = '' } = await context.eventBridge().send(
    new PutRuleCommand({
      Name: name,
      Description: description || undefined,
      EventPattern: trigger.eventPattern,
      ScheduleExpression: trigger.scheduleExpression,
      State: 'ENABLED',
    }),
  );
  return { ruleArn, eventBusName: DEFAULT_BUS, ruleName: name };
}

async function addTarget(
  context: LambdaContext,
  target: TriggerTarget,
  { ruleName, eventBusName }: RuleReference,
): Promise<void> {
  const { FailedEntries: failures = [] } = await context.eventBridge().send(
    new PutTargetsCommand({
      Rule: ruleName,
      EventBusName: eventBusName,
      Targets: [{ Id: targetResourceName(target), Arn: target.functionArn }],
    }),
  );
  const [failure] = failures;
  if (!failure) return;
  throw apiError(
    failure.ErrorCode ?? 'PutTargetsFailed',
    400,
    failure.ErrorMessage ?? 'EventBridge refused the target.',
  );
}

export async function createEventBridgeTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { rule }: EventBridgeTriggerInput,
): Promise<void> {
  let reference: RuleReference;
  if ('newRule' in rule) {
    reference = await createRule(context, rule.newRule);
  } else {
    const [, eventBusName = DEFAULT_BUS, ruleName = ''] = RULE_ARN_PATTERN.exec(rule.ruleArn) ?? [];
    reference = { ruleArn: rule.ruleArn, eventBusName, ruleName };
  }
  const permission = { principal: PRINCIPAL, sourceArn: reference.ruleArn };
  await connectWithPermission(context, target, permission, () =>
    addTarget(context, target, reference),
  );
}

/** Takes the function off the rule; the rule stays, as it may have other targets. */
export async function removeEventBridgeTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  trigger: EventBridgeTrigger,
): Promise<void> {
  await context.eventBridge().send(
    new RemoveTargetsCommand({
      Rule: trigger.ruleName,
      EventBusName: trigger.eventBusName,
      Ids: [trigger.targetId],
    }),
  );
  await revokePermissions(
    context,
    target,
    ({ principal, sourceArn }) => principal === PRINCIPAL && sourceArn === trigger.sourceArn,
  );
}
