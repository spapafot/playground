import { ListRuleNamesByTargetCommand } from '@aws-sdk/client-eventbridge';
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
