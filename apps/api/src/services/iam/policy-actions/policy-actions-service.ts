import {
  ACCESS_LEVELS,
  ACTIONS_BY_LEVEL as S3_ACTIONS_BY_LEVEL,
  type AccessLevel,
} from '../../s3/access-analyzer/access-levels.js';

export interface PolicyAction {
  name: string;
  accessLevel: AccessLevel;
}

export interface PolicyService {
  /** The IAM service prefix, as in "sqs:SendMessage". */
  prefix: string;
  name: string;
  actions: PolicyAction[];
}

type SdkModule = Record<string, unknown>;

interface CatalogSource {
  prefix: string;
  name: string;
  /** The service's SDK client, whose commands name its API operations. */
  load: () => Promise<SdkModule>;
}

/**
 * The services Playground covers whose IAM actions are their API operations. The SDK clients are
 * the API's own dependencies, so the list follows the installed SDK versions.
 */
const SDK_SOURCES: CatalogSource[] = [
  {
    prefix: 'access-analyzer',
    name: 'IAM Access Analyzer',
    load: () => import('@aws-sdk/client-accessanalyzer'),
  },
  { prefix: 'acm', name: 'Certificate Manager', load: () => import('@aws-sdk/client-acm') },
  { prefix: 'amplify', name: 'Amplify', load: () => import('@aws-sdk/client-amplify') },
  { prefix: 'bedrock', name: 'Bedrock', load: () => import('@aws-sdk/client-bedrock') },
  { prefix: 'cloudwatch', name: 'CloudWatch', load: () => import('@aws-sdk/client-cloudwatch') },
  {
    prefix: 'cognito-idp',
    name: 'Cognito User Pools',
    load: () => import('@aws-sdk/client-cognito-identity-provider'),
  },
  { prefix: 'dynamodb', name: 'DynamoDB', load: () => import('@aws-sdk/client-dynamodb') },
  { prefix: 'ec2', name: 'EC2', load: () => import('@aws-sdk/client-ec2') },
  { prefix: 'ecr', name: 'Elastic Container Registry', load: () => import('@aws-sdk/client-ecr') },
  { prefix: 'ecs', name: 'Elastic Container Service', load: () => import('@aws-sdk/client-ecs') },
  { prefix: 'events', name: 'EventBridge', load: () => import('@aws-sdk/client-eventbridge') },
  { prefix: 'iam', name: 'IAM', load: () => import('@aws-sdk/client-iam') },
  { prefix: 'kms', name: 'KMS', load: () => import('@aws-sdk/client-kms') },
  { prefix: 'lambda', name: 'Lambda', load: () => import('@aws-sdk/client-lambda') },
  { prefix: 'lightsail', name: 'Lightsail', load: () => import('@aws-sdk/client-lightsail') },
  {
    prefix: 'logs',
    name: 'CloudWatch Logs',
    load: () => import('@aws-sdk/client-cloudwatch-logs'),
  },
  { prefix: 'pipes', name: 'EventBridge Pipes', load: () => import('@aws-sdk/client-pipes') },
  { prefix: 'rds', name: 'RDS', load: () => import('@aws-sdk/client-rds') },
  {
    prefix: 'scheduler',
    name: 'EventBridge Scheduler',
    load: () => import('@aws-sdk/client-scheduler'),
  },
  {
    prefix: 'secretsmanager',
    name: 'Secrets Manager',
    load: () => import('@aws-sdk/client-secrets-manager'),
  },
  { prefix: 'sns', name: 'SNS', load: () => import('@aws-sdk/client-sns') },
  { prefix: 'sqs', name: 'SQS', load: () => import('@aws-sdk/client-sqs') },
  { prefix: 'sts', name: 'STS', load: () => import('@aws-sdk/client-sts') },
];

/** API operations whose IAM action has another name. */
const ACTION_RENAMES: Record<string, Record<string, string>> = {
  lambda: { Invoke: 'InvokeFunction', InvokeWithResponseStream: 'InvokeFunction' },
};

/** API Gateway authorizes its management API by HTTP method. */
const API_GATEWAY_ACTIONS: PolicyAction[] = [
  { name: 'DELETE', accessLevel: 'Write' },
  { name: 'GET', accessLevel: 'Read' },
  { name: 'PATCH', accessLevel: 'Write' },
  { name: 'POST', accessLevel: 'Write' },
  { name: 'PUT', accessLevel: 'Write' },
];

const COMMAND_EXPORT = /^([A-Z]\w*)Command$/;
const PERMISSIONS_ACTION =
  /^(?:(?:Put|Delete|Set|Create|Update|Attach|Detach|Add|Remove)\w*(?:Policy|Policies|Permission|Permissions|Grant)|RetireGrant|RevokeGrant)$/;
const READ_ACTION =
  /^(?:Get|Describe|Head|BatchGet|Query|Scan|Search|Lookup|Check|Validate|Preview|Estimate|Test|Simulate|Receive|Download|Select|Export)/;

/**
 * The access level of an action, from its verb: AWS's reference has no machine-readable source
 * in the SDK, so a few actions can land in another level than in AWS's reference.
 */
export function accessLevelOf(action: string): AccessLevel {
  if (/^(?:Tag|Untag)/.test(action)) return 'Tagging';
  if (action.startsWith('List')) return 'List';
  if (PERMISSIONS_ACTION.test(action)) return 'Permissions';
  if (READ_ACTION.test(action)) return 'Read';
  return 'Write';
}

export function toActions(prefix: string, sdkModule: SdkModule): PolicyAction[] {
  const renames = ACTION_RENAMES[prefix] ?? {};
  const names = new Set(
    Object.keys(sdkModule)
      .map((exportName) => COMMAND_EXPORT.exec(exportName)?.[1])
      .filter((name): name is string => name !== undefined)
      .map((name) => renames[name] ?? name),
  );
  return [...names]
    .sort((first, second) => first.localeCompare(second))
    .map((name) => ({ name, accessLevel: accessLevelOf(name) }));
}

function s3Actions(): PolicyAction[] {
  return ACCESS_LEVELS.flatMap((accessLevel) =>
    S3_ACTIONS_BY_LEVEL[accessLevel].map((name) => ({ name, accessLevel })),
  ).sort((first, second) => first.name.localeCompare(second.name));
}

async function buildCatalog(): Promise<PolicyService[]> {
  const sdkServices = await Promise.all(
    SDK_SOURCES.map(async ({ prefix, name, load }) => ({
      prefix,
      name,
      actions: toActions(prefix, await load()),
    })),
  );
  return [
    ...sdkServices,
    { prefix: 'apigateway', name: 'API Gateway', actions: API_GATEWAY_ACTIONS },
    { prefix: 's3', name: 'S3', actions: s3Actions() },
  ].sort((first, second) => first.name.localeCompare(second.name));
}

let catalog: Promise<PolicyService[]> | undefined;

/** The services and actions the visual policy editor offers; built once per API process. */
export function getPolicyActionCatalog(): Promise<PolicyService[]> {
  catalog ??= buildCatalog().catch((error: unknown) => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}
