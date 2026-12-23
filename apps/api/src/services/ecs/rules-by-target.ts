import { ListRuleNamesByTargetCommand } from '@aws-sdk/client-eventbridge';
import { DEFAULT_EVENT_BUS_NAME } from '../eventbridge/buses/bus-service.js';
import { getRule, type RuleDetail } from '../eventbridge/rules/rule-service.js';
import type { EcsContext } from './ecs-context.js';

/** The rules of the default event bus that send to a target, for example a cluster. */
export async function listRuleNamesByTarget(
  context: EcsContext,
  targetArn: string,
): Promise<string[]> {
  const ruleNames: string[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context.eventBridge
      .eventbridge()
      .send(new ListRuleNamesByTargetCommand({ TargetArn: targetArn, NextToken: nextToken }));
    ruleNames.push(...(page.RuleNames ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return ruleNames;
}

/** A rule of the default event bus, or null when it was deleted meanwhile or never existed. */
export async function findRule(context: EcsContext, ruleName: string): Promise<RuleDetail | null> {
  try {
    return await getRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, ruleName);
  } catch (error) {
    if (error instanceof Error && error.name === 'ResourceNotFoundException') return null;
    throw error;
  }
}
