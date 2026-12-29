import { lambdaPaths } from '../../lambda/lambda-paths';
import { dynamodbPaths } from '../../dynamodb/dynamodb-paths';
import { eventbridgePaths } from '../../eventbridge/eventbridge-paths';
import { resourceHref, resourceNameFromArn } from '../../resource-pages';
import { sqsPaths } from '../../sqs/sqs-paths';

export interface TaskResource {
  /** For example "Lambda: resize", or the call itself when it names no resource. */
  label: string;
  href: string | null;
}

const FUNCTION_ARN_PATTERN = /^arn:[^:]+:lambda:/;
/** A name, "<account>:function:<name>" or either with ":<version or alias>". */
const FUNCTION_NAME_PATTERN = /^(?:\d+:function:)?([^:]+)/;

function readParameters(call: Record<string, unknown>): Record<string, unknown> {
  if (typeof call.parameters !== 'string') return {};
  try {
    const parameters: unknown = JSON.parse(call.parameters);
    return typeof parameters === 'object' && parameters !== null
      ? (parameters as Record<string, unknown>)
      : {};
  } catch {
    // Cut texts are no JSON
    return {};
  }
}

function linked(service: string, name: string, href: string | null): TaskResource {
  return { label: `${service}: ${name}`, href };
}

function byArn(service: string, arn: string): TaskResource {
  return linked(service, resourceNameFromArn(arn).replace(/^stateMachine:/, ''), resourceHref(arn));
}

function functionResource(nameOrArn: string): TaskResource {
  if (nameOrArn.startsWith('arn:')) return byArn('Lambda', nameOrArn);
  const name = FUNCTION_NAME_PATTERN.exec(nameOrArn)?.[1] ?? nameOrArn;
  return linked('Lambda', name, lambdaPaths.function(name));
}

function busNameOf(entries: unknown): string | null {
  if (!Array.isArray(entries)) return null;
  const names = new Set(
    entries.map((entry: { EventBusName?: unknown } | null) => entry?.EventBusName ?? 'default'),
  );
  const [name] = names;
  return names.size === 1 && typeof name === 'string' ? name : null;
}

/** The resource that a task called, read from the parameters that it sent. */
function resourceOfParameters(parameters: Record<string, unknown>): TaskResource | null {
  const { FunctionName, QueueUrl, TopicArn, TableName, StateMachineArn, Entries } = parameters;
  if (typeof FunctionName === 'string') return functionResource(FunctionName);
  if (typeof QueueUrl === 'string') {
    const name = QueueUrl.split('/').at(-1) ?? QueueUrl;
    return linked('SQS', name, sqsPaths.queue(name));
  }
  if (typeof TopicArn === 'string') return byArn('SNS', TopicArn);
  if (typeof TableName === 'string') {
    const name = TableName.startsWith('arn:') ? resourceNameFromArn(TableName) : TableName;
    return linked('DynamoDB', name, dynamodbPaths.table(name));
  }
  if (typeof StateMachineArn === 'string') return byArn('Step Functions', StateMachineArn);
  const busName = busNameOf(Entries);
  if (busName === null) return null;
  return busName.startsWith('arn:')
    ? byArn('EventBridge', busName)
    : linked('EventBridge', busName, eventbridgePaths.eventBus(busName));
}

/**
 * What a task called, from the details of its "Scheduled" event: `resource` is the ARN of a
 * function, or with `resourceType` the call, such as "sendMessage" of "sqs".
 */
export function taskResource(call: Record<string, unknown> | null): TaskResource | null {
  if (typeof call?.resource !== 'string') return null;
  const { resource, resourceType } = call;
  if (FUNCTION_ARN_PATTERN.test(resource)) return functionResource(resource);
  return (
    resourceOfParameters(readParameters(call)) ?? {
      label: typeof resourceType === 'string' ? `${resourceType}:${resource}` : resource,
      href: null,
    }
  );
}
