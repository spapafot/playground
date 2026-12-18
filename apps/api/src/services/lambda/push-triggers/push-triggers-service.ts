import { z } from 'zod';
import { apiError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  type ApiGatewayTrigger,
  apiGatewayTriggerSchema,
  createApiGatewayTrigger,
  listApiGatewayTriggers,
  removeApiGatewayTrigger,
} from './api-gateway-trigger.js';
import { type CognitoTrigger, listCognitoTriggers } from './cognito-trigger.js';
import {
  createEventBridgeTrigger,
  type EventBridgeTrigger,
  eventBridgeTriggerSchema,
  listEventBridgeTriggers,
  removeEventBridgeTrigger,
} from './eventbridge-trigger.js';
import {
  createIotTrigger,
  type IotTrigger,
  iotTriggerSchema,
  listIotTriggers,
  removeIotTrigger,
} from './iot-trigger.js';
import {
  createLoadBalancerTrigger,
  listLoadBalancerTriggers,
  type LoadBalancerTrigger,
  loadBalancerTriggerSchema,
  removeLoadBalancerTrigger,
} from './load-balancer-trigger.js';
import {
  createLogsTrigger,
  listLogsTriggers,
  type LogsTrigger,
  logsTriggerSchema,
  removeLogsTrigger,
} from './logs-trigger.js';
import {
  createS3Trigger,
  listS3Triggers,
  removeS3Trigger,
  type S3Trigger,
  s3TriggerSchema,
} from './s3-trigger.js';
import {
  createSchedulerTrigger,
  listSchedulerTriggers,
  removeSchedulerTrigger,
  type SchedulerTrigger,
  schedulerTriggerSchema,
} from './scheduler-trigger.js';
import {
  createSnsTrigger,
  listSnsTriggers,
  removeSnsTrigger,
  type SnsTrigger,
  snsTriggerSchema,
} from './sns-trigger.js';
import { getTriggerTarget } from './trigger-target.js';

/** A resource of another service that pushes events to the function. */
export type PushTrigger =
  | ApiGatewayTrigger
  | CognitoTrigger
  | EventBridgeTrigger
  | IotTrigger
  | LoadBalancerTrigger
  | LogsTrigger
  | S3Trigger
  | SchedulerTrigger
  | SnsTrigger;

export const createPushTriggerSchema = z.discriminatedUnion('source', [
  apiGatewayTriggerSchema,
  eventBridgeTriggerSchema,
  iotTriggerSchema,
  loadBalancerTriggerSchema,
  logsTriggerSchema,
  s3TriggerSchema,
  schedulerTriggerSchema,
  snsTriggerSchema,
]);

const LISTERS = [
  listApiGatewayTriggers,
  listLoadBalancerTriggers,
  listCognitoTriggers,
  listLogsTriggers,
  listEventBridgeTriggers,
  listIotTriggers,
  listS3Triggers,
  listSchedulerTriggers,
  listSnsTriggers,
];

export async function listPushTriggers(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<PushTrigger[]> {
  const target = await getTriggerTarget(context, functionName, qualifier);
  const triggers = await Promise.all(LISTERS.map((list) => list(context, target)));
  return triggers.flat();
}

export async function createPushTrigger(
  context: LambdaContext,
  functionName: string,
  input: z.infer<typeof createPushTriggerSchema>,
  qualifier?: string,
): Promise<void> {
  const target = await getTriggerTarget(context, functionName, qualifier);
  switch (input.source) {
    case 'apigateway':
      return createApiGatewayTrigger(context, target, input);
    case 'elasticloadbalancing':
      return createLoadBalancerTrigger(context, target, input);
    case 'eventbridge':
      return createEventBridgeTrigger(context, target, input);
    case 'iot':
      return createIotTrigger(context, target, input);
    case 'logs':
      return createLogsTrigger(context, target, input);
    case 's3':
      return createS3Trigger(context, target, input);
    case 'scheduler':
      return createSchedulerTrigger(context, target, input);
    case 'sns':
      return createSnsTrigger(context, target, input);
  }
}

export async function removePushTrigger(
  context: LambdaContext,
  functionName: string,
  triggerId: string,
  qualifier?: string,
): Promise<void> {
  const trigger = (await listPushTriggers(context, functionName, qualifier)).find(
    ({ id }) => id === triggerId,
  );
  if (!trigger) {
    throw apiError('ResourceNotFoundException', 404, 'The trigger does not exist.');
  }
  const target = await getTriggerTarget(context, functionName, qualifier);
  switch (trigger.source) {
    case 'apigateway':
      return removeApiGatewayTrigger(context, target, trigger);
    case 'elasticloadbalancing':
      return removeLoadBalancerTrigger(context, target, trigger);
    case 'eventbridge':
      return removeEventBridgeTrigger(context, target, trigger);
    case 'iot':
      return removeIotTrigger(context, target, trigger);
    case 'logs':
      return removeLogsTrigger(context, target, trigger);
    case 's3':
      return removeS3Trigger(context, target, trigger);
    case 'scheduler':
      return removeSchedulerTrigger(context, trigger);
    case 'sns':
      return removeSnsTrigger(context, target, trigger);
    case 'cognito':
      throw apiError(
        'OperationNotPermitted',
        400,
        'Remove this trigger on the page of the user pool, under Extensions.',
      );
  }
}
