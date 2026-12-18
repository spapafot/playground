import type { QueueSummary } from '../../api/types';
import type {
  EventBusDetail,
  EventBusSummary,
  RuleDetail,
  RuleSummary,
  RuleTarget,
} from './eventbridge-types';

export const EVENTBRIDGE_API_PATH = '/api/eventbridge';
const ARN_PREFIX = 'arn:aws:events:us-east-1:000000000000';

/** API path of a bus, for mockApi routes. */
export function eventBusApiPath(eventBusName: string): string {
  return `${EVENTBRIDGE_API_PATH}/buses/${eventBusName}`;
}

/** API path of a rule, for mockApi routes. */
export function ruleApiPath(eventBusName: string, ruleName: string): string {
  return `${eventBusApiPath(eventBusName)}/rules/${ruleName}`;
}

/** Builds a bus as GET /api/eventbridge/buses returns it, for tests. */
export function createEventBusSummary(changes: Partial<EventBusSummary> = {}): EventBusSummary {
  const name = changes.name ?? 'default';
  const isDefault = name === 'default';
  return {
    name,
    arn: `${ARN_PREFIX}:event-bus/${name}`,
    description: null,
    createdAt: isDefault ? null : '2026-11-14T08:00:00.000Z',
    isDefault,
    ...changes,
  };
}

/** Builds a bus as GET /api/eventbridge/buses/:bus returns it, for tests. */
export function createEventBusDetail(changes: Partial<EventBusDetail> = {}): EventBusDetail {
  return {
    ...createEventBusSummary(changes),
    policy: null,
    kmsKeyIdentifier: null,
    deadLetterQueueArn: null,
    logging: null,
    modifiedAt: null,
    tags: {},
    ...changes,
  };
}

/** Builds a rule as GET /api/eventbridge/buses/:bus/rules returns it, for tests. */
export function createRuleSummary(changes: Partial<RuleSummary> = {}): RuleSummary {
  const name = changes.name ?? 'order-created';
  const eventBusName = changes.eventBusName ?? 'default';
  const busSegment = eventBusName === 'default' ? '' : `${eventBusName}/`;
  return {
    name,
    arn: `${ARN_PREFIX}:rule/${busSegment}${name}`,
    eventBusName,
    state: 'ENABLED',
    type: 'Standard',
    description: null,
    scheduleExpression: null,
    eventPattern: '{"source":["my.application"]}',
    managedBy: null,
    ...changes,
  };
}

export function createSqsTarget(changes: Partial<RuleTarget> = {}): RuleTarget {
  return {
    id: 'Target1',
    arn: 'arn:aws:sqs:us-east-1:000000000000:orders',
    kind: 'sqs',
    roleArn: null,
    input: null,
    sqsMessageGroupId: null,
    kinesisPartitionKeyPath: null,
    ecsTask: null,
    http: null,
    maximumRetryAttempts: 185,
    maximumEventAgeInSeconds: 86_400,
    deadLetterQueueArn: null,
    ...changes,
  };
}

/** Builds a rule as GET /api/eventbridge/buses/:bus/rules/:rule returns it, for tests. */
export function createRuleDetail(changes: Partial<RuleDetail> = {}): RuleDetail {
  return {
    ...createRuleSummary(changes),
    roleArn: null,
    targets: [createSqsTarget()],
    tags: {},
    ...changes,
  };
}

/** Builds a queue as GET /api/sqs/queues lists it, for the SQS target picker. */
export function createQueueOption(name: string): QueueSummary {
  return {
    name,
    url: `https://sqs.us-east-1.amazonaws.com/000000000000/${name}`,
    arn: `arn:aws:sqs:us-east-1:000000000000:${name}`,
    type: name.endsWith('.fifo') ? 'FIFO' : 'Standard',
    createdTimestamp: '2026-11-14T08:00:00.000Z',
    lastModifiedTimestamp: '2026-11-14T08:00:00.000Z',
    messagesAvailable: 0,
    messagesInFlight: 0,
    messagesDelayed: 0,
    encryption: 'Amazon SQS key (SSE-SQS)',
    contentBasedDeduplication: name.endsWith('.fifo') ? false : null,
  };
}
