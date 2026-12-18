import {
  CreateTopicRuleCommand,
  DeleteTopicRuleCommand,
  GetTopicRuleCommand,
  ListTopicRulesCommand,
  ReplaceTopicRuleCommand,
  type Action,
  type TopicRule,
} from '@aws-sdk/client-iot';
import { z } from 'zod';
import type { LambdaContext } from '../lambda-context.js';
import type { ResourceOption } from '../resource-options/resource-options-service.js';
import {
  connectWithPermission,
  emptyWhenMissing,
  permittedSources,
  revokePermissions,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 'iot.amazonaws.com';
const RULE_NAME_PATTERN = /^\w{1,128}$/;
/** arn:aws:iot:<region>:<account>:rule/<name> */
const RULE_ARN_PATTERN = /^arn:aws:iot:[a-z0-9-]+:\d{12}:rule\/(\w{1,128})$/;
const MAX_SQL_LENGTH = 1024;
const MAX_DESCRIPTION_LENGTH = 2048;
const SQL_VERSION = '2016-03-23';

export const iotTriggerSchema = z.object({
  source: z.literal('iot'),
  rule: z.union([
    z.object({ ruleArn: z.string().regex(RULE_ARN_PATTERN, 'Enter the ARN of an AWS IoT rule') }),
    z.object({
      newRule: z.object({
        name: z.string().regex(RULE_NAME_PATTERN, 'Use letters, digits and "_"'),
        description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
        sql: z.string().trim().min(1, 'Enter a rule query statement').max(MAX_SQL_LENGTH),
      }),
    }),
  ]),
});

export interface IotTrigger extends TriggerFields<'iot'> {
  ruleName: string;
  sql: string;
  description: string | null;
  isEnabled: boolean;
  /** The rule's actions besides this function, which keep the rule when the trigger goes. */
  otherActionCount: number;
}

function ruleArn(context: LambdaContext, target: TriggerTarget, ruleName: string): string {
  return `arn:aws:iot:${context.region}:${target.accountId}:rule/${ruleName}`;
}

function invokes(action: Action, target: TriggerTarget): boolean {
  return action.lambda?.functionArn === target.functionArn;
}

async function getRule(context: LambdaContext, ruleName: string): Promise<TopicRule> {
  const { rule } = await context.iot().send(new GetTopicRuleCommand({ ruleName }));
  return rule ?? {};
}

async function listRuleTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  sourceArn: string,
): Promise<IotTrigger[]> {
  const ruleName = RULE_ARN_PATTERN.exec(sourceArn)?.[1];
  if (!ruleName) return [];
  const rule = await getRule(context, ruleName);
  const actions = rule.actions ?? [];
  if (!actions.some((action) => invokes(action, target))) return [];
  return [
    {
      id: `iot:${ruleName}`,
      source: 'iot',
      sourceArn,
      ruleName,
      sql: rule.sql ?? '',
      description: rule.description || null,
      isEnabled: !rule.ruleDisabled,
      otherActionCount: actions.filter((action) => !invokes(action, target)).length,
    },
  ];
}

/** The rules the function's policy lets invoke it and whose actions still name it. */
export async function listIotTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<IotTrigger[]> {
  const triggers = await Promise.all(
    permittedSources(target, PRINCIPAL).map((sourceArn) =>
      emptyWhenMissing(listRuleTriggers(context, target, sourceArn)),
    ),
  );
  return triggers.flat();
}

/** The topic rules, for the "Existing rules" picker. */
export async function listIotRuleOptions(context: LambdaContext): Promise<ResourceOption[]> {
  const options: ResourceOption[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.iot().send(new ListTopicRulesCommand({ nextToken }));
    for (const { ruleArn: arn = '', ruleName: name = '' } of page.rules ?? []) {
      options.push({ arn, name });
    }
    nextToken = page.nextToken ?? undefined;
  } while (nextToken);
  return options;
}

/** ReplaceTopicRule takes the whole rule, so the fields it does not change are sent back. */
async function replaceActions(
  context: LambdaContext,
  ruleName: string,
  rule: TopicRule,
  actions: Action[],
): Promise<void> {
  await context.iot().send(
    new ReplaceTopicRuleCommand({
      ruleName,
      topicRulePayload: {
        sql: rule.sql,
        description: rule.description,
        actions,
        errorAction: rule.errorAction,
        ruleDisabled: rule.ruleDisabled,
        awsIotSqlVersion: rule.awsIotSqlVersion,
      },
    }),
  );
}

export async function createIotTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { rule }: z.infer<typeof iotTriggerSchema>,
): Promise<void> {
  const action: Action = { lambda: { functionArn: target.functionArn } };
  const ruleName =
    'newRule' in rule ? rule.newRule.name : (RULE_ARN_PATTERN.exec(rule.ruleArn)?.[1] ?? '');
  const permission = { principal: PRINCIPAL, sourceArn: ruleArn(context, target, ruleName) };
  await connectWithPermission(context, target, permission, async () => {
    if ('newRule' in rule) {
      await context.iot().send(
        new CreateTopicRuleCommand({
          ruleName,
          topicRulePayload: {
            sql: rule.newRule.sql,
            description: rule.newRule.description || undefined,
            actions: [action],
            ruleDisabled: false,
            awsIotSqlVersion: SQL_VERSION,
          },
        }),
      );
      return;
    }
    const existing = await getRule(context, ruleName);
    const actions = existing.actions ?? [];
    if (actions.some((item) => invokes(item, target))) return;
    await replaceActions(context, ruleName, existing, [...actions, action]);
  });
}

/**
 * Deletes the rule when the function is its only action, as Playground has no IoT console to do
 * it; a rule with other actions only loses this one. The permission goes in both cases.
 */
export async function removeIotTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  trigger: IotTrigger,
): Promise<void> {
  const rule = await getRule(context, trigger.ruleName);
  const otherActions = (rule.actions ?? []).filter((action) => !invokes(action, target));
  if (otherActions.length === 0) {
    await context.iot().send(new DeleteTopicRuleCommand({ ruleName: trigger.ruleName }));
  } else {
    await replaceActions(context, trigger.ruleName, rule, otherActions);
  }
  await revokePermissions(
    context,
    target,
    ({ principal, sourceArn }) => principal === PRINCIPAL && sourceArn === trigger.sourceArn,
  );
}
