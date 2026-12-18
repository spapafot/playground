import { SERVICE_ICONS, type ServiceIconRef } from '../../../components/service-icons';
import { EMPTY_VALUE } from '../../../config';
import type { EventSourceMapping } from '../lambda-types';
import { externalPaths } from '../lambda-paths';
import { describeResource } from '../resource-links';
import { isTriggerActive } from './poller-form';
import type { ApiGatewayTrigger, PushTrigger, Trigger } from './trigger-types';

const NO_VALUE = 'None';
const UNLIMITED = -1;

export interface TriggerDetail {
  label: string;
  value: string;
}

/** How the Triggers tab, the diagram and the dialogs show a trigger. */
export interface TriggerDescription {
  id: string;
  /** The console's name of the source, for example "SQS". */
  serviceName: string;
  icon: ServiceIconRef | null;
  name: string;
  href: string | null;
  arn: string;
  state: string | null;
  /** The URL that invokes the function, for an API. */
  endpoint: string | null;
  details: TriggerDetail[];
  /** What deleting the trigger leaves behind or takes along. */
  deleteNote: string | null;
}

function orNone(value: string | number | null): string {
  return value === null || value === 0 || value === '' ? NO_VALUE : String(value);
}

/** EventBridge rules and schedules answer "ENABLED"; mappings and the console show "Enabled". */
const RULE_STATE_LABELS: Record<string, string> = {
  ENABLED: 'Enabled',
  DISABLED: 'Disabled',
  ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS: 'Enabled with all CloudTrail management events',
};

function formatRuleState(state: string | null): string | null {
  return state === null ? null : (RULE_STATE_LABELS[state] ?? state);
}

function yesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

function limit(value: number, unit = ''): string {
  return value === UNLIMITED ? 'No limit' : `${value}${unit}`;
}

/** Only the settings the source has: Lambda answers none of the stream settings for a queue. */
function streamDetails(mapping: EventSourceMapping): TriggerDetail[] {
  const details: TriggerDetail[] = [];
  const add = (label: string, value: string | null) => {
    if (value !== null) details.push({ label, value });
  };
  add('Starting position', mapping.startingPosition);
  add('Topic name', mapping.topic);
  add('Consumer group ID', mapping.consumerGroupId);
  add('Queue name', mapping.queue);
  if (mapping.maximumRetryAttempts !== null) {
    add('Retry attempts', limit(mapping.maximumRetryAttempts));
  }
  if (mapping.maximumRecordAgeInSeconds !== null) {
    add('Maximum age of record', limit(mapping.maximumRecordAgeInSeconds, ' seconds'));
  }
  if (mapping.bisectBatchOnFunctionError !== null) {
    add('Split batch on error', yesNo(mapping.bisectBatchOnFunctionError));
  }
  if (mapping.parallelizationFactor !== null) {
    add('Concurrent batches per shard', String(mapping.parallelizationFactor));
  }
  if (mapping.tumblingWindowInSeconds !== null) {
    add('Tumbling window duration', orNone(mapping.tumblingWindowInSeconds));
  }
  if (mapping.startingPosition !== null) {
    add('On-failure destination', orNone(mapping.onFailureDestinationArn));
  }
  return details;
}

export function describeMapping(mapping: EventSourceMapping): TriggerDescription {
  const arn = mapping.eventSourceArn ?? '';
  const resource = describeResource(arn);
  const { provisionedPollers } = mapping;
  const details: TriggerDetail[] = [
    { label: 'Activate trigger', value: yesNo(isTriggerActive(mapping)) },
    { label: 'Batch size', value: String(mapping.batchSize ?? EMPTY_VALUE) },
    { label: 'Batch window', value: orNone(mapping.maximumBatchingWindowInSeconds) },
    { label: 'Event source mapping ARN', value: mapping.eventSourceMappingArn ?? EMPTY_VALUE },
    ...streamDetails(mapping),
  ];
  if (resource?.serviceName === 'SQS') {
    details.push({ label: 'Maximum concurrency', value: orNone(mapping.maximumConcurrency) });
  }
  if (provisionedPollers) {
    details.push({
      label: 'Provisioned mode',
      value: `${provisionedPollers.minimum} to ${provisionedPollers.maximum} event pollers`,
    });
  }
  details.push(
    { label: 'Report batch item failures', value: yesNo(mapping.reportBatchItemFailures) },
    { label: 'UUID', value: mapping.uuid },
  );
  return {
    id: mapping.uuid,
    serviceName: resource?.serviceName ?? 'Event source',
    icon: resource?.icon ?? null,
    name: resource?.name ?? arn,
    href: resource?.href ?? null,
    arn,
    state: mapping.state,
    endpoint: null,
    details,
    deleteNote: null,
  };
}

function describeApi(trigger: ApiGatewayTrigger) {
  return {
    serviceName: 'API Gateway',
    icon: SERVICE_ICONS.apigateway,
    name: trigger.apiName,
    href: externalPaths.api(trigger.apiType, trigger.apiId),
    endpoint: trigger.apiEndpoint,
    details: [
      { label: 'API type', value: trigger.apiType },
      {
        label: 'Authorization',
        value: trigger.requiresApiKey ? 'API key' : trigger.authorization,
      },
      { label: 'Method', value: orNone(trigger.method) },
      { label: 'Resource path', value: trigger.resourcePath },
      { label: 'Stage', value: orNone(trigger.stage) },
    ],
    deleteNote:
      'Lambda removes the permission of the API. The route stays in API Gateway and answers with an error until you delete it there.',
  };
}

type PushDescription = Pick<
  TriggerDescription,
  'serviceName' | 'icon' | 'name' | 'href' | 'details'
> &
  Partial<Pick<TriggerDescription, 'state' | 'endpoint' | 'deleteNote'>>;

function describePushSource(trigger: PushTrigger): PushDescription {
  switch (trigger.source) {
    case 'apigateway':
      return describeApi(trigger);
    case 'cognito':
      return {
        serviceName: 'Cognito',
        icon: SERVICE_ICONS.cognito,
        name: trigger.userPoolName,
        href: externalPaths.userPoolExtensions(trigger.userPoolId),
        details: [{ label: 'Trigger types', value: trigger.triggerTypes.join(', ') }],
      };
    case 'elasticloadbalancing':
      return {
        serviceName: 'Application Load Balancer',
        icon: SERVICE_ICONS.ec2,
        name: trigger.loadBalancerName,
        href: externalPaths.loadBalancer(trigger.loadBalancerName),
        details: [
          { label: 'Listener', value: trigger.listener },
          { label: 'Host', value: orNone(trigger.host) },
          { label: 'Path', value: orNone(trigger.path) },
          { label: 'Target group ARN', value: trigger.targetGroupArn },
        ],
        deleteNote: 'The listener rule that forwards to the function is deleted.',
      };
    case 'eventbridge':
      return {
        serviceName: 'EventBridge (CloudWatch Events)',
        icon: SERVICE_ICONS.eventbridge,
        name: trigger.ruleName,
        href: externalPaths.eventBridgeRule(trigger.eventBusName, trigger.ruleName),
        state: formatRuleState(trigger.state),
        details: [
          { label: 'Description', value: orNone(trigger.description) },
          { label: 'Event bus', value: trigger.eventBusName },
          trigger.scheduleExpression
            ? { label: 'Schedule expression', value: trigger.scheduleExpression }
            : { label: 'Event pattern', value: orNone(trigger.eventPattern) },
        ],
        deleteNote: 'The rule stays in EventBridge without this target.',
      };
    case 'iot':
      return {
        ...describeSource(trigger.sourceArn),
        state: trigger.isEnabled ? 'Enabled' : 'Disabled',
        details: [
          { label: 'Description', value: orNone(trigger.description) },
          { label: 'Rule query statement', value: trigger.sql },
        ],
        deleteNote:
          trigger.otherActionCount > 0
            ? 'The rule stays in AWS IoT with its other actions.'
            : 'The rule is deleted, because the function is its only action.',
      };
    case 'logs':
      return {
        serviceName: 'CloudWatch Logs',
        icon: SERVICE_ICONS.cloudwatch,
        name: trigger.logGroupName,
        href: externalPaths.logGroup(trigger.logGroupName),
        details: [
          { label: 'Filter name', value: trigger.filterName },
          { label: 'Filter pattern', value: orNone(trigger.filterPattern) },
        ],
      };
    case 's3':
      return {
        ...describeSource(trigger.sourceArn),
        details: [
          { label: 'Event types', value: trigger.events.join(', ') },
          { label: 'Notification name', value: trigger.notificationName },
          { label: 'Prefix', value: orNone(trigger.prefix) },
          { label: 'Suffix', value: orNone(trigger.suffix) },
        ],
      };
    case 'scheduler':
      return {
        serviceName: 'EventBridge Scheduler',
        icon: SERVICE_ICONS.eventbridge,
        name: trigger.scheduleName,
        href: null,
        state: formatRuleState(trigger.state),
        details: [
          { label: 'Schedule expression', value: orNone(trigger.scheduleExpression) },
          { label: 'Time zone', value: orNone(trigger.timezone) },
          { label: 'Schedule group', value: trigger.groupName },
        ],
        deleteNote: 'The schedule is deleted, because the function is its only target.',
      };
    case 'sns':
      return {
        ...describeSource(trigger.sourceArn),
        details: [{ label: 'Subscription ARN', value: trigger.subscriptionArn }],
      };
  }
}

function describeSource(
  arn: string,
): Pick<TriggerDescription, 'serviceName' | 'icon' | 'name' | 'href'> {
  return (
    describeResource(arn) ?? { serviceName: 'Event source', icon: null, name: arn, href: null }
  );
}

export function describeTrigger(trigger: Trigger): TriggerDescription {
  if (trigger.kind === 'mapping') return describeMapping(trigger.mapping);
  const { push } = trigger;
  return {
    state: null,
    endpoint: null,
    deleteNote: null,
    ...describePushSource(push),
    id: push.id,
    arn: push.sourceArn,
  };
}

/** The triggers of a user pool are set on its own page, as in the console. */
export function isRemovable(trigger: Trigger): boolean {
  return trigger.kind === 'mapping' || trigger.push.source !== 'cognito';
}
