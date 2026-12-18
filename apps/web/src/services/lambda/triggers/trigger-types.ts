import type { EventSourceMapping } from '../lambda-types';

interface TriggerFields<Source extends string> {
  id: string;
  source: Source;
  sourceArn: string;
}

export type ApiType = 'HTTP' | 'WEBSOCKET' | 'REST';
export type ApiSecurity = 'OPEN' | 'AWS_IAM' | 'API_KEY';

export interface ApiGatewayTrigger extends TriggerFields<'apigateway'> {
  apiId: string;
  apiName: string;
  apiType: ApiType;
  /** Null for a WebSocket API, whose routes have no method. */
  method: string | null;
  resourcePath: string;
  stage: string | null;
  authorization: string;
  requiresApiKey: boolean;
  apiEndpoint: string | null;
}

export interface CognitoTrigger extends TriggerFields<'cognito'> {
  userPoolId: string;
  userPoolName: string;
  triggerTypes: string[];
}

export interface EventBridgeTrigger extends TriggerFields<'eventbridge'> {
  ruleName: string;
  eventBusName: string;
  targetId: string;
  state: string | null;
  description: string | null;
  eventPattern: string | null;
  scheduleExpression: string | null;
}

export interface IotTrigger extends TriggerFields<'iot'> {
  ruleName: string;
  sql: string;
  description: string | null;
  isEnabled: boolean;
  /** The rule's actions besides this function, which keep the rule when the trigger goes. */
  otherActionCount: number;
}

export interface LoadBalancerTrigger extends TriggerFields<'elasticloadbalancing'> {
  loadBalancerName: string;
  listener: string;
  ruleArn: string;
  isDefaultRule: boolean;
  path: string | null;
  host: string | null;
  targetGroupArn: string;
}

export interface LogsTrigger extends TriggerFields<'logs'> {
  logGroupName: string;
  filterName: string;
  filterPattern: string;
}

export interface S3Trigger extends TriggerFields<'s3'> {
  notificationName: string;
  events: string[];
  prefix: string | null;
  suffix: string | null;
}

export interface SchedulerTrigger extends TriggerFields<'scheduler'> {
  scheduleName: string;
  groupName: string;
  state: string | null;
  scheduleExpression: string | null;
  timezone: string | null;
}

export interface SnsTrigger extends TriggerFields<'sns'> {
  subscriptionArn: string;
}

/** A resource of another service that invokes the function itself. */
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

/** An event source mapping (Lambda polls the source) or a push trigger. */
export type Trigger =
  { kind: 'mapping'; mapping: EventSourceMapping } | { kind: 'push'; push: PushTrigger };

export interface NewApi {
  type: ApiType;
  name: string;
  stage: string;
  cors: boolean;
  detailedMetrics: boolean;
}

export interface NewRule {
  name: string;
  description?: string;
  eventPattern?: string;
  scheduleExpression?: string;
}

export interface NewIotRule {
  name: string;
  description?: string;
  /** The rule query statement, for example "SELECT * FROM 'iot/topic'". */
  sql: string;
}

/** The body of POST /functions/:name/push-triggers. */
export type CreatePushTriggerInput =
  | {
      source: 'apigateway';
      api: { apiId: string; stage: string } | { newApi: NewApi };
      security: ApiSecurity;
    }
  | { source: 'elasticloadbalancing'; listenerArn: string; path: string; host?: string }
  | { source: 'eventbridge'; rule: { ruleArn: string } | { newRule: NewRule } }
  | { source: 'iot'; rule: { ruleArn: string } | { newRule: NewIotRule } }
  | { source: 'logs'; logGroupName: string; filterName: string; filterPattern: string }
  | { source: 's3'; bucketArn: string; events: string[]; prefix?: string; suffix?: string }
  | {
      source: 'scheduler';
      name: string;
      description?: string;
      scheduleExpression: string;
      timezone?: string;
      payload?: string;
    }
  | { source: 'sns'; topicArn: string };

export interface ApiOption {
  id: string;
  name: string;
  type: ApiType;
  stages: string[];
}
