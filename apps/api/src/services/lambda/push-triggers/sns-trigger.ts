import {
  paginateListSubscriptionsByTopic,
  SubscribeCommand,
  UnsubscribeCommand,
} from '@aws-sdk/client-sns';
import { z } from 'zod';
import { arnSchema } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  connectWithPermission,
  emptyWhenMissing,
  permittedSources,
  revokePermissions,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 'sns.amazonaws.com';
const LAMBDA_PROTOCOL = 'lambda';

export const snsTriggerSchema = z.object({ source: z.literal('sns'), topicArn: arnSchema });

export interface SnsTrigger extends TriggerFields<'sns'> {
  subscriptionArn: string;
}

async function listTopicTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  topicArn: string,
): Promise<SnsTrigger[]> {
  const triggers: SnsTrigger[] = [];
  const pages = paginateListSubscriptionsByTopic({ client: context.sns() }, { TopicArn: topicArn });
  for await (const { Subscriptions: subscriptions = [] } of pages) {
    for (const { Protocol, Endpoint, SubscriptionArn: subscriptionArn = '' } of subscriptions) {
      if (Protocol !== LAMBDA_PROTOCOL || Endpoint !== target.functionArn) continue;
      triggers.push({
        id: `sns:${subscriptionArn}`,
        source: 'sns',
        sourceArn: topicArn,
        subscriptionArn,
      });
    }
  }
  return triggers;
}

export async function listSnsTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<SnsTrigger[]> {
  const triggers = await Promise.all(
    permittedSources(target, PRINCIPAL).map((topicArn) =>
      emptyWhenMissing(listTopicTriggers(context, target, topicArn)),
    ),
  );
  return triggers.flat();
}

export async function createSnsTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { topicArn }: z.infer<typeof snsTriggerSchema>,
): Promise<void> {
  const permission = { principal: PRINCIPAL, sourceArn: topicArn };
  await connectWithPermission(context, target, permission, () =>
    context.sns().send(
      new SubscribeCommand({
        TopicArn: topicArn,
        Protocol: LAMBDA_PROTOCOL,
        Endpoint: target.functionArn,
      }),
    ),
  );
}

export async function removeSnsTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  trigger: SnsTrigger,
): Promise<void> {
  await context.sns().send(new UnsubscribeCommand({ SubscriptionArn: trigger.subscriptionArn }));
  // A topic holds one subscription per function, so its permission has no other use
  await revokePermissions(
    context,
    target,
    ({ principal, sourceArn }) => principal === PRINCIPAL && sourceArn === trigger.sourceArn,
  );
}
