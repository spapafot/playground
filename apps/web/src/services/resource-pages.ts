import { cloudwatchPaths } from './cloudwatch/cloudwatch-paths';
import { dynamodbPaths } from './dynamodb/dynamodb-paths';
import { ecrPaths } from './ecr/ecr-paths';
import { ecsPaths } from './ecs/ecs-paths';
import { eventbridgePaths } from './eventbridge/eventbridge-paths';
import { iamPaths } from './iam/iam-paths';
import { kmsPaths } from './kms/kms-paths';
import { lambdaPaths } from './lambda/lambda-paths';
import { s3Paths } from './s3/s3-paths';
import { secretsManagerPaths } from './secretsmanager/secretsmanager-paths';
import { snsPaths } from './sns/sns-paths';
import { sqsPaths } from './sqs/sqs-paths';
import { stepFunctionsPaths } from './stepfunctions/stepfunctions-paths';

const SERVICE_SEGMENT = 2;
const RESOURCE_SEGMENT = 5;
const LOG_GROUP_PREFIX = 'log-group:';
// "api-destination/<name>/<id>" and "connection/<name>/<id>" end in an ID, not the name
const NAME_THEN_ID_PATTERN = /^(?:api-destination|connection)\/([^/]+)\//;
const TABLE_STREAM_PATTERN = /^table\/([^/]+)\/stream\//;

/**
 * The name of the resource that an ARN points at: the queue, topic, function or bus name.
 * Lambda ARNs can end in a version or alias, so the name is the segment after "function".
 * A table stream is known by its table: its own name is only a timestamp. Log group names and
 * API paths hold slashes of their own. API destinations and connections end in an ID.
 */
export function resourceNameFromArn(arn: string): string {
  const segments = arn.split(':');
  if (segments[2] === 'lambda') {
    const functionIndex = segments.indexOf('function');
    return functionIndex >= 0 ? (segments[functionIndex + 1] ?? arn) : arn;
  }
  const resource = segments.slice(5).join(':');
  if (!resource) return arn;
  if (segments[2] === 'execute-api') return resource;
  if (resource.startsWith(LOG_GROUP_PREFIX)) {
    return resource.slice(LOG_GROUP_PREFIX.length).replace(/:\*$/, '');
  }
  const tableName = TABLE_STREAM_PATTERN.exec(resource)?.[1];
  if (tableName) return tableName;
  const namedResource = NAME_THEN_ID_PATTERN.exec(resource)?.[1];
  if (namedResource) return namedResource;
  return resource.slice(resource.lastIndexOf('/') + 1);
}

/** Everything after the account, for example "table/orders" or "function:resize:live". */
function resourceOf(arn: string): string {
  return arn.split(':').slice(RESOURCE_SEGMENT).join(':');
}

type FindPage = (arn: string, name: string) => string | null;

/** By the service segment of the ARN. A service without an entry has no pages in Playground. */
const PAGES = new Map<string, FindPage>(
  Object.entries({
    sqs: (_arn, name) => sqsPaths.queue(name),
    sns: (arn) => snsPaths.topic(arn),
    // An object ARN leads to its bucket
    s3: (arn) => s3Paths.bucket(resourceOf(arn).split('/')[0] ?? ''),
    lambda: (_arn, name) => lambdaPaths.function(name),
    dynamodb: (_arn, name) => dynamodbPaths.table(name),
    logs: (_arn, name) => cloudwatchPaths.logGroup(name),
    iam: (arn, name) => {
      if (arn.includes(':policy/')) return iamPaths.policy(arn);
      if (arn.includes(':user/')) return iamPaths.user(name);
      return arn.includes(':group/') ? iamPaths.group(name) : iamPaths.role(name);
    },
    kms: (arn, name) => (arn.includes(':key/') ? kmsPaths.customerKey(name) : null),
    secretsmanager: (arn) => secretsManagerPaths.secret(arn),
    ecr: (arn) => ecrPaths.repository(resourceOf(arn).replace(/^repository\//, '')),
    ecs: (arn, name) => {
      if (arn.includes(':cluster/')) return ecsPaths.cluster(name);
      return arn.includes(':task-definition/') ? ecsPaths.taskDefinition(name) : null;
    },
    events: (arn, name) => {
      if (arn.includes(':event-bus/')) return eventbridgePaths.eventBus(name);
      if (arn.includes(':api-destination/')) return eventbridgePaths.apiDestination(name);
      return arn.includes(':connection/') ? eventbridgePaths.connection(name) : null;
    },
    states: (arn) => {
      // "stateMachine:<name>", also with a version or an alias, and "execution:<name>:<execution>"
      const [kind, machineName, executionName] = resourceOf(arn).split(':');
      if (!machineName) return null;
      if (kind === 'stateMachine') return stepFunctionsPaths.stateMachine(machineName);
      return kind === 'execution' && executionName
        ? stepFunctionsPaths.execution(machineName, executionName)
        : null;
    },
  } satisfies Record<string, FindPage>),
);

/** The Playground page of the resource behind an ARN, or null when Playground has none. */
export function resourceHref(arn: string): string | null {
  const findPage = PAGES.get(arn.split(':')[SERVICE_SEGMENT] ?? '');
  return findPage ? findPage(arn, resourceNameFromArn(arn)) : null;
}
