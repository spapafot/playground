import { createHash } from 'node:crypto';
import { DeleteLogGroupCommand, DescribeLogGroupsCommand } from '@aws-sdk/client-cloudwatch-logs';
import { DEFAULT_EVENT_BUS_NAME } from '../../eventbridge/buses/bus-service.js';
import {
  createRule,
  deleteRule,
  enableRule,
  getRule,
  type RuleState,
} from '../../eventbridge/rules/rule-service.js';
import { logGroupArn } from '../../eventbridge/targets/log-group.js';
import { withRollback } from '../../shared/with-rollback.js';
import { getClusterArn } from '../clusters/clusters-service.js';
import { invalidParameter } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import { listRuleNamesByTarget } from '../rules-by-target.js';

const RULE_NAME_PREFIX = 'ecs-event-capture-';
const MAX_RULE_NAME_LENGTH = 64;
const HASH_LENGTH = 8;
const CLUSTER_ARN_PART = ':cluster/';

export interface EventCapture {
  isOn: boolean;
  logGroupName: string;
  /** The EventBridge rule that writes the events; null while there is none. */
  ruleName: string | null;
}

interface CaptureRule {
  name: string;
  state: RuleState;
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

/** The rule is found by its target, so one that was made in another way counts too. */
async function findCaptureRule(
  context: EcsContext,
  clusterName: string,
): Promise<CaptureRule | null> {
  const targetArn = await logGroupArn(context.eventBridge, eventLogGroupName(clusterName));
  const [ruleName] = await listRuleNamesByTarget(context, targetArn);
  if (!ruleName) return null;
  const { name, state } = await getRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, ruleName);
  return { name, state };
}

export async function getEventCapture(
  context: EcsContext,
  clusterName: string,
): Promise<EventCapture> {
  await getClusterArn(context, clusterName);
  const rule = await findCaptureRule(context, clusterName);
  return {
    isOn: rule?.state === 'ENABLED',
    logGroupName: eventLogGroupName(clusterName),
    ruleName: rule?.name ?? null,
  };
}

async function logGroupExists(context: EcsContext, logGroupName: string): Promise<boolean> {
  const { logGroups = [] } = await context
    .logs()
    .send(new DescribeLogGroupsCommand({ logGroupNamePrefix: logGroupName }));
  return logGroups.some((logGroup) => logGroup.logGroupName === logGroupName);
}

/** Makes the log group, its access policy and the rule; the EventBridge module does the first two. */
export async function turnOnEventCapture(
  context: EcsContext,
  clusterName: string,
): Promise<EventCapture> {
  const clusterArn = await getClusterArn(context, clusterName);
  const rule = await findCaptureRule(context, clusterName);
  const logGroupName = eventLogGroupName(clusterName);
  if (rule) {
    await enableRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, rule.name);
    return { isOn: true, logGroupName, ruleName: rule.name };
  }
  const ruleName = captureRuleName(clusterName);
  await withRollback(async (onFailure) => {
    if (!(await logGroupExists(context, logGroupName))) {
      onFailure(() => context.logs().send(new DeleteLogGroupCommand({ logGroupName })));
    }
    const { targetError } = await createRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, {
      name: ruleName,
      description: `Saves the Amazon ECS events of the cluster ${clusterName}`,
      state: 'ENABLED',
      eventPattern: captureEventPattern(clusterArn),
      targets: [{ arn: await logGroupArn(context.eventBridge, logGroupName) }],
    });
    if (targetError) {
      onFailure(() => deleteRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, ruleName));
      throw invalidParameter(targetError);
    }
  });
  return { isOn: true, logGroupName, ruleName };
}

/** Deletes the rule. The log group stays: the events saved so far belong to the user. */
export async function turnOffEventCapture(context: EcsContext, clusterName: string): Promise<void> {
  await getClusterArn(context, clusterName);
  const rule = await findCaptureRule(context, clusterName);
  if (rule) await deleteRule(context.eventBridge, DEFAULT_EVENT_BUS_NAME, rule.name);
}
