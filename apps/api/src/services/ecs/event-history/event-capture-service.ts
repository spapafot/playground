import { createHash } from 'node:crypto';
import { DeleteLogGroupCommand, DescribeLogGroupsCommand } from '@aws-sdk/client-cloudwatch-logs';
import { DEFAULT_EVENT_BUS_NAME } from '../../eventbridge/buses/bus-service.js';
import {
  addRuleTarget,
  createRule,
  deleteRule,
  enableRule,
  removeTargets,
  type RuleDetail,
} from '../../eventbridge/rules/rule-service.js';
import { logGroupArn } from '../../eventbridge/targets/log-group.js';
import { withRollback } from '../../shared/with-rollback.js';
import { getClusterArn } from '../clusters/clusters-service.js';
import { invalidParameter } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import { findRule, listRuleNamesByTarget } from '../rules-by-target.js';

const RULE_NAME_PREFIX = 'ecs-event-capture-';
const MAX_RULE_NAME_LENGTH = 64;
const HASH_LENGTH = 8;
const CLUSTER_ARN_PART = ':cluster/';

export interface EventCapture {
  isOn: boolean;
  logGroupName: string;
  /** The EventBridge rules that write the events; none while event capture is off. */
  rules: EventCaptureRule[];
}

export interface EventCaptureRule {
  name: string;
  /** False for a rule with another use: turning off then only takes the log group from it. */
  isDeletedWhenOff: boolean;
}

interface CaptureRule extends EventCaptureRule {
  /** The rule's targets that are the log group. */
  targetIds: string[];
}

/** Where the console keeps the events of a cluster. */
export function eventLogGroupName(clusterName: string): string {
  return `/aws/events/ecs/containerinsights/${clusterName}/performance`;
}

/** Cluster names can be longer than rule names; the hash keeps two long ones apart. */
export function captureRuleName(clusterName: string): string {
  const name = `${RULE_NAME_PREFIX}${clusterName}`;
  if (name.length <= MAX_RULE_NAME_LENGTH) return name;
  const hash = createHash('sha256').update(clusterName).digest('hex').slice(0, HASH_LENGTH);
  return `${name.slice(0, MAX_RULE_NAME_LENGTH - HASH_LENGTH - 1)}-${hash}`;
}

/** Deployment events carry no cluster ARN, only the service's ARN as their resource. */
function captureEventPattern(clusterArn: string): string {
  const servicePrefix = `${clusterArn.replace(CLUSTER_ARN_PART, ':service/')}/`;
  return JSON.stringify({
    source: ['aws.ecs'],
    $or: [{ detail: { clusterArn: [clusterArn] } }, { resources: [{ prefix: servicePrefix }] }],
  });
}

function toCaptureRule(rule: RuleDetail, clusterName: string, targetArn: string): CaptureRule {
  const targetIds = rule.targets.filter(({ arn }) => arn === targetArn).map(({ id }) => id);
  return {
    name: rule.name,
    isDeletedWhenOff:
      rule.name === captureRuleName(clusterName) && targetIds.length === rule.targets.length,
    targetIds,
  };
}

/** The rules are found by their target, so one that was made in another way counts too. */
async function findCaptureRules(context: EcsContext, clusterName: string): Promise<CaptureRule[]> {
  const targetArn = await logGroupArn(context.eventBridge, eventLogGroupName(clusterName));
  const ruleNames = await listRuleNamesByTarget(context, targetArn);
  const rules = await Promise.all(ruleNames.map((ruleName) => findRule(context, ruleName)));
  return rules.flatMap((rule) =>
    rule?.state === 'ENABLED' ? [toCaptureRule(rule, clusterName, targetArn)] : [],
  );
}

export async function getEventCapture(
  context: EcsContext,
  clusterName: string,
): Promise<EventCapture> {
  await getClusterArn(context, clusterName);
  const rules = await findCaptureRules(context, clusterName);
  return {
    isOn: rules.length > 0,
    logGroupName: eventLogGroupName(clusterName),
    rules: rules.map(({ name, isDeletedWhenOff }) => ({ name, isDeletedWhenOff })),
  };
}

async function logGroupExists(context: EcsContext, logGroupName: string): Promise<boolean> {
  const { logGroups = [] } = await context
    .logs()
    .send(new DescribeLogGroupsCommand({ logGroupNamePrefix: logGroupName }));
  return logGroups.some((logGroup) => logGroup.logGroupName === logGroupName);
}

/** Playground's rule is still there when it was disabled, or kept for its other targets. */
async function useOwnRuleAgain(
  context: EcsContext,
  rule: RuleDetail,
  targetArn: string,
): Promise<void> {
  const { eventBridge } = context;
  await withRollback(async (onFailure) => {
    if (!rule.targets.some(({ arn }) => arn === targetArn)) {
      const targetId = await addRuleTarget(eventBridge, DEFAULT_EVENT_BUS_NAME, rule.name, {
        arn: targetArn,
      });
      onFailure(() => removeTargets(eventBridge, DEFAULT_EVENT_BUS_NAME, rule.name, [targetId]));
    }
    await enableRule(eventBridge, DEFAULT_EVENT_BUS_NAME, rule.name);
  });
}

/**
 * Makes the log group, its access policy and the rule; the EventBridge module does the first two.
 * A disabled rule with another name stays as it is: enabling it would start its other targets too.
 */
export async function turnOnEventCapture(context: EcsContext, clusterName: string): Promise<void> {
  const clusterArn = await getClusterArn(context, clusterName);
  if ((await findCaptureRules(context, clusterName)).length > 0) return;
  const logGroupName = eventLogGroupName(clusterName);
  const targetArn = await logGroupArn(context.eventBridge, logGroupName);
  const ruleName = captureRuleName(clusterName);
  const ownRule = await findRule(context, ruleName);
  if (ownRule) {
    await useOwnRuleAgain(context, ownRule, targetArn);
    return;
  }
  await withRollback(async (onFailure) => {
    if (!(await logGroupExists(context, logGroupName))) {
      onFailure(() => context.logs().send(new DeleteLogGroupCommand({ logGroupName })));
    }
    const { targetError } = await createRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, {
      name: ruleName,
      description: `Saves the Amazon ECS events of the cluster ${clusterName}`,
      state: 'ENABLED',
      eventPattern: captureEventPattern(clusterArn),
      targets: [{ arn: targetArn }],
    });
    if (targetError) {
      onFailure(() => deleteRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, ruleName));
      throw invalidParameter(targetError);
    }
  });
}

/**
 * Deletes Playground's own rule, and takes only the log group from a rule that someone else made
 * or that has other targets. The log group stays: the events saved so far belong to the user.
 */
export async function turnOffEventCapture(context: EcsContext, clusterName: string): Promise<void> {
  await getClusterArn(context, clusterName);
  const { eventBridge } = context;
  for (const { name, isDeletedWhenOff, targetIds } of await findCaptureRules(
    context,
    clusterName,
  )) {
    if (isDeletedWhenOff) await deleteRule(eventBridge, DEFAULT_EVENT_BUS_NAME, name);
    else await removeTargets(eventBridge, DEFAULT_EVENT_BUS_NAME, name, targetIds);
  }
}
