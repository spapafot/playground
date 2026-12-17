import { GetTopicAttributesCommand, SetTopicAttributesCommand } from '@aws-sdk/client-sns';
import { grantInvokePermission, lambdaStatementId } from '../../shared/lambda-permission.js';
import {
  addQueuePolicyStatement,
  mergePolicyStatement,
  type PolicyStatement,
} from '../../shared/resource-policy.js';
import { isDefaultEventBus } from '../buses/bus-service.js';
import type { EventBridgeContext } from '../eventbridge-context.js';
import { targetKindFromArn } from '../targets/target-kind.js';
import type { RuleTargetInput } from './rule-targets.js';

const EVENTS_SERVICE_PRINCIPAL = 'events.amazonaws.com';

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

async function grantQueueAccess(
  context: EventBridgeContext,
  queueArn: string,
  sid: string,
  ruleArn: string,
): Promise<void> {
  await addQueuePolicyStatement(
    context.sqs(),
    queueArn,
    eventsSendStatement(sid, 'sqs:SendMessage', queueArn, ruleArn),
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
  const policy = mergePolicyStatement(
    attributes.Attributes?.Policy,
    eventsSendStatement(sid, 'sns:Publish', topicArn, ruleArn),
  );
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

/**
 * The emulator, like AWS, drops events for SQS, SNS and Lambda targets whose resource policy
 * does not let EventBridge send to them. The console adds that statement when a target is
 * chosen, so Playground does the same.
 */
export async function grantTargetAccess(
  context: EventBridgeContext,
  eventBusName: string,
  ruleName: string,
  ruleArn: string,
  targets: Array<RuleTargetInput & { id: string }>,
): Promise<void> {
  for (const target of targets) {
    const sid = permissionStatementId(eventBusName, ruleName, target.id);
    const kind = targetKindFromArn(target.arn);
    if (kind === 'sqs') await grantQueueAccess(context, target.arn, sid, ruleArn);
    if (kind === 'sns') await grantTopicAccess(context, target.arn, sid, ruleArn);
    if (kind === 'lambda') await grantFunctionAccess(context, target.arn, sid, ruleArn);
  }
}
