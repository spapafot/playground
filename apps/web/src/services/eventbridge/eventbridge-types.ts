/** Shapes of the /api/eventbridge routes; they mirror apps/api/src/services/eventbridge. */

import type { LogLevel } from './components/logging-draft';
import type { DeliverySettings } from './targets/delivery-settings';
import type { EcsTask } from './targets/ecs-task-model';

/** The tags of a form, and those that it was opened with: only the difference is saved. */
export interface TagsChange {
  tags: Record<string, string>;
  loaded: Record<string, string>;
}

export type RuleState = 'ENABLED' | 'DISABLED';
export type RuleType = 'Standard' | 'Scheduled';
export type TargetKind =
  | 'sqs'
  | 'sns'
  | 'lambda'
  | 'events'
  | 'api-destination'
  | 'states'
  | 'kinesis'
  | 'firehose'
  | 'ecs'
  | 'logs'
  | 'execute-api'
  | 'codebuild'
  | 'codepipeline'
  | 'glue'
  | 'ssm'
  | 'aws-sdk'
  | 'other';

export interface EventBusSummary {
  name: string;
  arn: string;
  description: string | null;
  createdAt: string | null;
  isDefault: boolean;
}

export interface EventBusDetail extends EventBusSummary {
  policy: string | null;
  /** Null when AWS's own key encrypts the events. */
  kmsKeyIdentifier: string | null;
  deadLetterQueueArn: string | null;
  logging: {
    level: LogLevel;
    includesDetail: boolean;
    /** Null when the records go to no CloudWatch log group. */
    logGroupName: string | null;
  } | null;
  modifiedAt: string | null;
  tags: Record<string, string>;
}

export interface RuleSummary {
  name: string;
  arn: string;
  eventBusName: string;
  state: RuleState;
  type: RuleType;
  description: string | null;
  scheduleExpression: string | null;
  eventPattern: string | null;
  managedBy: string | null;
}

/** What a target receives instead of the whole event. */
export type TargetInput =
  | { type: 'path'; path: string }
  | { type: 'constant'; text: string }
  | { type: 'transformer'; paths: Record<string, string>; template: string };

/** What a request to an API carries besides its body. */
export interface TargetHttp {
  pathParameters: string[];
  headers: Record<string, string>;
  queryStrings: Record<string, string>;
}

export interface RuleTarget extends DeliverySettings {
  id: string;
  arn: string;
  kind: TargetKind;
  roleArn: string | null;
  /** Null when the target receives the whole event. */
  input: TargetInput | null;
  sqsMessageGroupId: string | null;
  kinesisPartitionKeyPath: string | null;
  ecsTask: EcsTask | null;
  http: TargetHttp | null;
}

export interface RuleDetail extends RuleSummary {
  roleArn: string | null;
  targets: RuleTarget[];
  tags: Record<string, string>;
}

/** The body of PUT /buses/:bus. What is left out is cleared. */
export interface EventBusSettingsInput {
  description?: string;
  kmsKeyIdentifier?: string;
  deadLetterQueueArn?: string;
  /** Without a log group, the records keep going where they go now. */
  logging?: { level: LogLevel; includesDetail: boolean; logGroupName?: string };
}

export interface EventBusEdit {
  settings: EventBusSettingsInput;
  /** The settings that the form was opened with: only the difference is saved. */
  loaded: EventBusSettingsInput;
}

export interface EventBusPolicyEdit {
  /** Null removes the policy. */
  policy: string | null;
  /** The policy that the page was opened with. */
  loaded: string | null;
}

export interface CreateEventBusInput extends EventBusSettingsInput {
  name: string;
  tags?: Record<string, string>;
}

export interface RuleTargetInput {
  /** Kept when editing; the API generates IDs for new targets. */
  id?: string;
  arn: string;
  roleArn?: string;
  input?: TargetInput;
  sqsMessageGroupId?: string;
  kinesisPartitionKeyPath?: string;
  ecsTask?: EcsTask;
  http?: TargetHttp;
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  deadLetterQueueArn?: string;
}

export interface RuleInput {
  description?: string;
  state: RuleState;
  /** JSON text. Exactly one of eventPattern and scheduleExpression is set. */
  eventPattern?: string;
  scheduleExpression?: string;
  targets: RuleTargetInput[];
  tags?: Record<string, string>;
}

export interface CreateRuleInput extends RuleInput {
  name: string;
}

export interface CreatedRule {
  arn: string;
  /** Set when the rule was created but its targets could not be added. */
  targetError: string | null;
}

export interface EventEntryInput {
  eventBusName: string;
  source: string;
  detailType: string;
  /** JSON text of the event detail. */
  detail: string;
  resources?: string[];
}

export interface EventEntryResult {
  eventId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface PutEventsResult {
  failedEntryCount: number;
  entries: EventEntryResult[];
}

export interface TestEventPatternInput {
  /** JSON text of the pattern. */
  eventPattern: string;
  /** The sample event; the API fills in envelope fields it leaves out. */
  event: Record<string, unknown>;
}

/** Identifies a rule across buses, for actions on several selected rules. */
export interface RuleRef {
  eventBusName: string;
  name: string;
}

export interface RuleActionFailure {
  rule: RuleRef;
  message: string;
}

/** Outcome of an action applied to several rules one by one. */
export interface RuleBatchResult {
  succeeded: RuleRef[];
  failed: RuleActionFailure[];
}
