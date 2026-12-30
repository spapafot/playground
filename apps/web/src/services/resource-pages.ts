import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../config';
import { acmPaths } from './acm/acm-paths';
import { apigatewayPaths } from './apigateway/apigateway-paths';
import { cloudformationPaths } from './cloudformation/cloudformation-paths';
import { cloudFrontPaths } from './cloudfront/cloudfront-paths';
import { cloudwatchPaths } from './cloudwatch/cloudwatch-paths';
import { dynamodbPaths } from './dynamodb/dynamodb-paths';
import { ec2Paths } from './ec2/ec2-paths';
import { ecrPaths } from './ecr/ecr-paths';
import { ecsPaths } from './ecs/ecs-paths';
import { eventbridgePaths } from './eventbridge/eventbridge-paths';
import { firehosePaths } from './firehose/firehose-paths';
import { iamPaths } from './iam/iam-paths';
import { kinesisPaths } from './kinesis/kinesis-paths';
import { kmsPaths } from './kms/kms-paths';
import { lambdaPaths } from './lambda/lambda-paths';
import { route53Paths } from './route53/route53-paths';
import { s3Paths } from './s3/s3-paths';
import { secretsManagerPaths } from './secretsmanager/secretsmanager-paths';
import { snsPaths } from './sns/sns-paths';
import { sqsPaths } from './sqs/sqs-paths';
import { parameterNameFromArn, ssmPaths } from './ssm/ssm-paths';
import { stepFunctionsPaths } from './stepfunctions/stepfunctions-paths';
import { wafKeyFromArn, wafPaths } from './waf/waf-paths';

const SERVICE_SEGMENT = 2;
const REGION_SEGMENT = 3;
const ACCOUNT_SEGMENT = 4;
const RESOURCE_SEGMENT = 5;
const SECRET_ARN_LENGTH = 7;
const LOG_GROUP_PREFIX = 'log-group:';
// "api-destination/<name>/<id>", "connection/<name>/<id>" and "loadbalancer/app/<name>/<id>" end in
// an ID, not the name. A Classic Load Balancer is "loadbalancer/<name>"
const NAME_THEN_ID_PATTERN =
  /^(?:api-destination|connection|loadbalancer\/(?:app|net|gwy))\/([^/]+)\//;
const TABLE_STREAM_PATTERN = /^table\/([^/]+)\/stream\//;
// "stream/<name>", and "stream/<name>/consumer/<consumer>:<time>" for one of its consumers
const DATA_STREAM_PATTERN = /^stream\/([^/]+)/;

/**
 * The name of the resource that an ARN points at: the queue, topic, function or bus name.
 * Lambda ARNs can end in a version or alias, so the name is the segment after "function".
 * A table stream is known by its table: its own name is only a timestamp. Log group names and
 * API paths hold slashes of their own, and so do the names of parameters. API destinations,
 * connections and load balancers end in an ID.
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
  if (segments[2] === 'ssm' && resource.startsWith('parameter/')) return parameterNameFromArn(arn);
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
      if (arn.includes(':group/')) return iamPaths.group(name);
      return arn.includes(':role/') ? iamPaths.role(name) : null;
    },
    kinesis: (arn) => {
      const streamName = DATA_STREAM_PATTERN.exec(resourceOf(arn))?.[1];
      return streamName ? kinesisPaths.stream(streamName) : null;
    },
    firehose: (arn, name) => (arn.includes(':deliverystream/') ? firehosePaths.stream(name) : null),
    kms: (arn, name) => (arn.includes(':key/') ? kmsPaths.customerKey(name) : null),
    // ECS adds ":<key>:<version stage>:<version>" to the ARN
    secretsmanager: (arn) =>
      secretsManagerPaths.secret(arn.split(':').slice(0, SECRET_ARN_LENGTH).join(':')),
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
    acm: (arn, name) => (arn.includes(':certificate/') ? acmPaths.certificate(name) : null),
    elasticloadbalancing: (arn, name) => {
      const [type, ...rest] = resourceOf(arn).split('/');
      return type === 'loadbalancer'
        ? ec2Paths.loadBalancer(name, { classic: rest.length === 1 })
        : null;
    },
    // The emulator keeps the domain names of REST and HTTP APIs apart. Both ARNs end in
    // "/domainnames/<name>", and only that of a REST API names the account
    apigateway: (arn, name) =>
      resourceOf(arn).startsWith('/domainnames/')
        ? apigatewayPaths.domainName(arn.split(':')[ACCOUNT_SEGMENT] ? 'rest' : 'http', name)
        : null,
    cloudfront: (arn, name) => {
      if (arn.includes(':distribution/')) return cloudFrontPaths.distribution(name);
      if (arn.includes(':function/')) return cloudFrontPaths.function(name);
      return arn.includes(':origin-access-control/') ? cloudFrontPaths.accessControl(name) : null;
    },
    route53: (arn, name) => {
      if (arn.includes(':hostedzone/')) return route53Paths.hostedZone(name);
      if (arn.includes(':healthcheck/')) return route53Paths.healthCheck(name);
      return arn.includes(':cidrcollection/') ? route53Paths.cidrCollection(name) : null;
    },
    ssm: (arn, name) => (arn.includes(':parameter/') ? ssmPaths.parameter(name) : null),
    states: (arn) => {
      // "stateMachine:<name>", also with a version or an alias, and "execution:<name>:<execution>"
      const [kind, machineName, executionName] = resourceOf(arn).split(':');
      if (!machineName) return null;
      if (kind === 'stateMachine') return stepFunctionsPaths.stateMachine(machineName);
      return kind === 'execution' && executionName
        ? stepFunctionsPaths.execution(machineName, executionName)
        : null;
    },
    wafv2: (arn) => {
      const key = wafKeyFromArn(arn);
      if (!key) return null;
      if (arn.includes('/webacl/')) return wafPaths.webAcl(key);
      if (arn.includes('/rulegroup/')) return wafPaths.ruleGroup(key);
      if (arn.includes('/ipset/')) return wafPaths.ipSet(key);
      return arn.includes('/regexpatternset/') ? wafPaths.regexPatternSet(key) : null;
    },
    // The ID of a stack is its ARN, which also finds a stack that was deleted
    cloudformation: (arn) => (arn.includes(':stack/') ? cloudformationPaths.stack(arn) : null),
  } satisfies Record<string, FindPage>),
);

/** The emulator has one Region and one account. IAM has none of the former, and AWS policies "aws". */
function isOfEmulator(arn: string): boolean {
  const [region = '', accountId = ''] = arn.split(':').slice(REGION_SEGMENT, RESOURCE_SEGMENT);
  return (
    ['', DEFAULT_REGION].includes(region) && ['', 'aws', DEFAULT_ACCOUNT_ID].includes(accountId)
  );
}

/**
 * The Playground page of the resource behind an ARN, or null when Playground has none. A resource
 * of another Region or account has none either: its name could be that of another resource here.
 */
export function resourceHref(arn: string): string | null {
  if (!isOfEmulator(arn)) return null;
  const findPage = PAGES.get(arn.split(':')[SERVICE_SEGMENT] ?? '');
  return findPage ? findPage(arn, resourceNameFromArn(arn)) : null;
}
