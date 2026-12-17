import {
  DescribeResourcePoliciesCommand,
  PutResourcePolicyCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import type { Target } from '@aws-sdk/client-eventbridge';
import { GetTopicAttributesCommand, SetTopicAttributesCommand } from '@aws-sdk/client-sns';
import { grantInvokePermission, lambdaStatementId } from '../../shared/lambda-permission.js';
import {
  addQueuePolicyStatement,
  mergePolicyStatement,
  type PolicyStatement,
  queueSendStatement,
} from '../../shared/resource-policy.js';
import { isDefaultEventBus } from '../buses/bus-service.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import { ensureLogGroup, logGroupNameFromArn } from '../targets/log-group.js';
import { targetKindFromArn } from '../targets/target-kind.js';

const EVENTS_SERVICE_PRINCIPAL = 'events.amazonaws.com';
const LOG_DELIVERY_PRINCIPAL = 'delivery.logs.amazonaws.com';
/** The account has room for ten of these policies, so the console keeps one for every rule. */
const LOGS_POLICY_NAME = 'TrustEventsToStoreLogEvents';
const LOGS_STATEMENT_ID = 'TrustEventsToStoreLogEvent';
const EVENTS_LOG_GROUP_PREFIX = '/aws/events/';
const DEAD_LETTER_QUEUE_SUFFIX = '_dlq';

/** Matches the console's statement IDs; custom buses are named too so rules on two buses differ. */
export function permissionStatementId(
  eventBusName: string,
  ruleName: string,
  targetId: string,
): string {
  const busPart = isDefaultEventBus(eventBusName) ? '' : `${eventBusName}_`;
  return `AWSEvents_${busPart}${ruleName}_${targetId}`;
}

async function grantQueueAccess(
  context: EventBridgeContext,
  queueArn: string,
  sid: string,
  ruleArn: string,
): Promise<void> {
  await addQueuePolicyStatement(
    context.sqs(),
    queueArn,
    queueSendStatement(sid, EVENTS_SERVICE_PRINCIPAL, queueArn, ruleArn),
  );
}

async function grantTopicAccess(
  context: EventBridgeContext,
  topicArn: string,
  sid: string,
  ruleArn: string,
): Promise<void> {
  const attributes = await context
    .sns()
    .send(new GetTopicAttributesCommand({ TopicArn: topicArn }));
  const policy = mergePolicyStatement(attributes.Attributes?.Policy, {
    Sid: sid,
    Effect: 'Allow',
    Principal: { Service: EVENTS_SERVICE_PRINCIPAL },
    Action: 'sns:Publish',
    Resource: topicArn,
    Condition: { ArnEquals: { 'aws:SourceArn': ruleArn } },
  });
  if (policy === null) return;
  await context.sns().send(
    new SetTopicAttributesCommand({
      TopicArn: topicArn,
      AttributeName: 'Policy',
      AttributeValue: policy,
    }),
  );
}

async function grantFunctionAccess(
  context: EventBridgeContext,
  functionArn: string,
  sid: string,
  ruleArn: string,
): Promise<void> {
  await grantInvokePermission(context.lambda(), {
    functionArn,
    principal: EVENTS_SERVICE_PRINCIPAL,
    sourceArn: ruleArn,
    statementId: lambdaStatementId(sid),
  });
}

async function findLogsPolicy(context: EventBridgeContext): Promise<string | undefined> {
  let nextToken: string | undefined;
  do {
    const page = await context.logs().send(new DescribeResourcePoliciesCommand({ nextToken }));
    const policy = page.resourcePolicies?.find(({ policyName }) => policyName === LOGS_POLICY_NAME);
    if (policy) return policy.policyDocument;
    nextToken = page.nextToken;
  } while (nextToken);
  return undefined;
}

/** Log groups have no policy of their own here: one account policy names the groups. */
async function grantLogGroupAccess(
  context: EventBridgeContext,
  arn: string,
  sid: string,
): Promise<void> {
  const logGroupName = logGroupNameFromArn(arn);
  if (!logGroupName) return;
  await ensureLogGroup(context, logGroupName);
  const isEventsGroup = logGroupName.startsWith(EVENTS_LOG_GROUP_PREFIX);
  const groupArn = arn.replace(/:\*$/, '');
  const statement: PolicyStatement = {
    Sid: isEventsGroup ? LOGS_STATEMENT_ID : sid.replaceAll(/[^A-Za-z0-9]/g, ''),
    Effect: 'Allow',
    Principal: { Service: [EVENTS_SERVICE_PRINCIPAL, LOG_DELIVERY_PRINCIPAL] },
    Action: ['logs:CreateLogStream', 'logs:PutLogEvents'],
    Resource: isEventsGroup
      ? `${groupArn.slice(0, -logGroupName.length)}${EVENTS_LOG_GROUP_PREFIX}*:*`
      : `${groupArn}:*`,
  };
  const policyDocument = mergePolicyStatement(await findLogsPolicy(context), statement);
  if (policyDocument === null) return;
  await context
    .logs()
    .send(new PutResourcePolicyCommand({ policyName: LOGS_POLICY_NAME, policyDocument }));
}

/**
 * The emulator, like AWS, drops events for targets whose resource policy does not let
 * EventBridge send to them. The console adds that statement when a target is chosen, so
 * Playground does the same. A target with an execution role is reached as that role instead.
 */
export async function grantTargetAccess(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  ruleArn: string,
  targets: Target[],
): Promise<void> {
  for (const target of targets) {
    const arn = target.Arn ?? '';
    const sid = permissionStatementId(eventBusName, ruleName, target.Id ?? '');
    const deadLetterQueueArn = target.DeadLetterConfig?.Arn;
    if (deadLetterQueueArn) {
      const queueSid = `${sid}${DEAD_LETTER_QUEUE_SUFFIX}`;
      await grantQueueAccess(context, deadLetterQueueArn, queueSid, ruleArn);
    }
    if (target.RoleArn) continue;
    const kind = targetKindFromArn(arn);
    if (kind === 'sqs') await grantQueueAccess(context, arn, sid, ruleArn);
    if (kind === 'sns') await grantTopicAccess(context, arn, sid, ruleArn);
    if (kind === 'lambda') await grantFunctionAccess(context, arn, sid, ruleArn);
    if (kind === 'logs') await grantLogGroupAccess(context, arn, sid);
  }
}
