import type { PermissionStatement } from '../shared/service-role.js';

/** What a new execution role is made for. */
export interface RoleUsage {
  definition: string;
  /** Names the state machine itself, which starts the child executions of a distributed Map. */
  stateMachineName: string;
  writesLogs: boolean;
  isTracingEnabled: boolean;
  kmsKeyId: string | null;
  region: string;
  accountId: string;
}

/** One row of "Review auto-generated permissions". */
export interface RolePermission {
  /** For example "AWS Lambda". */
  service: string;
  actions: string[];
  /** Empty when the permission is not generated. */
  resources: string[];
  /** False for a call that Playground does not know the permissions of. */
  isGenerated: boolean;
}

type JsonObject = Record<string, unknown>;
type Account = Pick<RoleUsage, 'region' | 'accountId'>;

/** The arguments of a task. A value that is only known when the state runs is left out. */
type Arguments = Record<string, unknown>;

const INVOKE_FUNCTION = 'lambda:InvokeFunction';
const OPTIMIZED_PREFIX = 'arn:aws:states:::';
const SDK_PREFIX = `${OPTIMIZED_PREFIX}aws-sdk:`;
/** The random end that Secrets Manager gives the ARN of each secret. */
const SECRET_ARN_SUFFIX_PATTERN = /-[A-Za-z0-9]{6}$/;
const LAMBDA_FUNCTION_PATTERN = /^arn:[^:]+:lambda:[^:]+:[^:]+:function:[^:]+/;
const ANY_RESOURCE = '*';

const XRAY_ACTIONS = [
  'xray:PutTraceSegments',
  'xray:PutTelemetryRecords',
  'xray:GetSamplingRules',
  'xray:GetSamplingTargets',
];
/** What AWS lists for the logs of a state machine. None of them can be limited to a log group. */
const LOG_ACTIONS = [
  'logs:CreateLogDelivery',
  'logs:CreateLogStream',
  'logs:GetLogDelivery',
  'logs:UpdateLogDelivery',
  'logs:DeleteLogDelivery',
  'logs:ListLogDeliveries',
  'logs:PutLogEvents',
  'logs:PutResourcePolicy',
  'logs:DescribeResourcePolicies',
  'logs:DescribeLogGroups',
];
const KMS_ACTIONS = ['kms:Decrypt', 'kms:DescribeKey', 'kms:GenerateDataKey'];

/** Names of AWS SDK clients whose IAM prefix is another one. */
const IAM_PREFIX_BY_SDK_SERVICE: Record<string, string> = {
  apigatewayv2: 'apigateway',
  bedrockagent: 'bedrock',
  bedrockagentruntime: 'bedrock',
  bedrockruntime: 'bedrock',
  cloudwatchlogs: 'logs',
  cognitoidentity: 'cognito-identity',
  cognitoidentityprovider: 'cognito-idp',
  elasticloadbalancingv2: 'elasticloadbalancing',
  eventbridge: 'events',
  rdsdata: 'rds-data',
  sesv2: 'ses',
  sfn: 'states',
};

/** Operations whose IAM action has another name. */
const ACTIONS_BY_SDK_CALL: Record<string, string[]> = {
  'bedrockruntime:converse': ['bedrock:InvokeModel'],
  'dynamodb:executeStatement': [
    'dynamodb:PartiQLDelete',
    'dynamodb:PartiQLInsert',
    'dynamodb:PartiQLSelect',
    'dynamodb:PartiQLUpdate',
  ],
  'dynamodb:transactGetItems': ['dynamodb:GetItem'],
  'dynamodb:transactWriteItems': [
    'dynamodb:ConditionCheckItem',
    'dynamodb:DeleteItem',
    'dynamodb:PutItem',
    'dynamodb:UpdateItem',
  ],
  'lambda:invoke': [INVOKE_FUNCTION],
  's3:copyObject': ['s3:GetObject', 's3:PutObject'],
  's3:deleteObjects': ['s3:DeleteObject'],
  's3:headBucket': ['s3:ListBucket'],
  's3:headObject': ['s3:GetObject'],
  's3:listBuckets': ['s3:ListAllMyBuckets'],
  's3:listObjects': ['s3:ListBucket'],
  's3:listObjectsV2': ['s3:ListBucket'],
  'sns:publishBatch': ['sns:Publish'],
  'sqs:sendMessageBatch': ['sqs:SendMessage'],
};

const SERVICE_NAMES: Record<string, string> = {
  dynamodb: 'Amazon DynamoDB',
  events: 'Amazon EventBridge',
  kms: 'AWS KMS',
  lambda: 'AWS Lambda',
  logs: 'Amazon CloudWatch Logs',
  s3: 'Amazon S3',
  secretsmanager: 'AWS Secrets Manager',
  sns: 'Amazon SNS',
  sqs: 'Amazon SQS',
  states: 'AWS Step Functions',
  sts: 'AWS STS',
  xray: 'AWS X-Ray',
};

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function serviceName(iamPrefix: string): string {
  return SERVICE_NAMES[iamPrefix] ?? iamPrefix;
}

function generated(actions: string[], resources: string[]): RolePermission {
  const [iamPrefix = ''] = (actions[0] ?? '').split(':');
  return { service: serviceName(iamPrefix), actions, resources, isGenerated: true };
}

/** A text that is written in the definition, and not a JSONata expression. */
function fixedText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' && !value.startsWith('{%') ? value : null;
}

/** `value` as an ARN, `prefix` and `value` when it is a name, and "*" when it is not known. */
function arnOf(value: unknown, prefix: string): string {
  const text = fixedText(value);
  if (text === null) return ANY_RESOURCE;
  return text.startsWith('arn:') ? text : `${prefix}${text}`;
}

/** The function, and its versions and aliases, which IAM checks as resources of their own. */
function functionResources(value: unknown, { region, accountId }: Account): string[] {
  const text = fixedText(value);
  if (text === null) return [ANY_RESOURCE];
  const prefix = `arn:aws:lambda:${region}:${accountId}:function:`;
  // A name, "<name>:<qualifier>", "<account>:function:<name>" or an ARN
  const arn = text.startsWith('arn:') ? text : `${prefix}${text.replace(/^\d+:function:/, '')}`;
  const functionArn = LAMBDA_FUNCTION_PATTERN.exec(arn)?.[0] ?? arn;
  return [functionArn, `${functionArn}:*`];
}

function tableResources(value: unknown, { region, accountId }: Account): string[] {
  const arn = arnOf(value, `arn:aws:dynamodb:${region}:${accountId}:table/`);
  return arn === ANY_RESOURCE ? [arn] : [arn, `${arn}/index/*`];
}

function queueResources(value: unknown, { region, accountId }: Account): string[] {
  const queueName = fixedText(value)?.split('/').at(-1);
  return [queueName ? `arn:aws:sqs:${region}:${accountId}:${queueName}` : ANY_RESOURCE];
}

function busResources(entries: unknown, { region, accountId }: Account): string[] {
  if (!Array.isArray(entries)) return [ANY_RESOURCE];
  const prefix = `arn:aws:events:${region}:${accountId}:event-bus/`;
  const buses = entries.map((entry) => {
    if (!isObject(entry)) return ANY_RESOURCE;
    if ('EventBusName.$' in entry) return ANY_RESOURCE;
    return arnOf(entry.EventBusName ?? 'default', prefix);
  });
  return [...new Set(buses)];
}

/** The buckets of a call and their objects. "CopySource" is "<bucket>/<key>". */
function bucketResources({ Bucket: bucket, CopySource: source, ...rest }: Arguments): string[] {
  if ('CopySource.$' in rest) return [ANY_RESOURCE];
  const names = [
    fixedText(bucket),
    ...(source === undefined ? [] : [fixedText(source)?.replace(/^\//, '').split('/')[0] ?? null]),
  ];
  // An ARN here is that of an access point, whose objects have ARNs of another form
  if (names.some((name) => !name || name.startsWith('arn:'))) return [ANY_RESOURCE];
  return [...new Set(names)].flatMap((name) => [`arn:aws:s3:::${name}`, `arn:aws:s3:::${name}/*`]);
}

function secretResources(value: unknown, { region, accountId }: Account): string[] {
  const arn = arnOf(value, `arn:aws:secretsmanager:${region}:${accountId}:secret:`);
  if (arn === ANY_RESOURCE) return [arn];
  // A name can end like the random part, so it gets both forms
  const withSuffix = `${arn}-??????`;
  return SECRET_ARN_SUFFIX_PATTERN.test(arn) ? [arn, withSuffix] : [withSuffix];
}

/** The state machine of an ARN with or without a version or alias, and those of it. */
function stateMachineResources(value: unknown, { region, accountId }: Account): string[] {
  const text = arnOf(value, `arn:aws:states:${region}:${accountId}:stateMachine:`);
  if (text === ANY_RESOURCE) return [text];
  const arn = text.split(':').slice(0, 7).join(':');
  return [arn, `${arn}:*`];
}

function executionsOf(stateMachineArns: string[]): string[] {
  const [arn] = stateMachineArns;
  if (arn === undefined || arn === ANY_RESOURCE) return [ANY_RESOURCE];
  return [`${arn.replace(':stateMachine:', ':execution:')}:*`];
}

function nestedExecutionPermissions(
  taskArguments: Arguments,
  waitsForResult: boolean,
  { region, accountId }: Account,
): RolePermission[] {
  const stateMachineArns = stateMachineResources(taskArguments.StateMachineArn, {
    region,
    accountId,
  });
  const start = generated(['states:StartExecution'], stateMachineArns);
  if (!waitsForResult) return [start];
  return [
    start,
    generated(['states:DescribeExecution', 'states:StopExecution'], executionsOf(stateMachineArns)),
    // Step Functions waits for the nested execution with a rule of its own
    generated(
      ['events:PutTargets', 'events:PutRule', 'events:DescribeRule'],
      [
        `arn:aws:events:${region}:${accountId}:rule/StepFunctionsGetEventsForStepFunctionsExecutionRule`,
      ],
    ),
  ];
}

/** The resources of a call to one of the services that Playground reads the arguments of. */
function resourcesOf(service: string, taskArguments: Arguments, account: Account): string[] {
  switch (service) {
    case 'lambda':
      return functionResources(taskArguments.FunctionName, account);
    case 'sqs':
      return queueResources(taskArguments.QueueUrl, account);
    case 'sns':
      return [arnOf(taskArguments.TopicArn, `arn:aws:sns:${account.region}:${account.accountId}:`)];
    case 'dynamodb':
      return tableResources(taskArguments.TableName, account);
    case 'events':
      return busResources(taskArguments.Entries, account);
    case 'states':
      return stateMachineResources(taskArguments.StateMachineArn, account);
    case 's3':
      return bucketResources(taskArguments);
    case 'secretsmanager':
      return secretResources(taskArguments.SecretId, account);
    default:
      return [ANY_RESOURCE];
  }
}

const OPTIMIZED_ACTIONS: Record<string, string> = {
  'lambda:invoke': INVOKE_FUNCTION,
  'sqs:sendMessage': 'sqs:SendMessage',
  'sns:publish': 'sns:Publish',
  'dynamodb:getItem': 'dynamodb:GetItem',
  'dynamodb:putItem': 'dynamodb:PutItem',
  'dynamodb:updateItem': 'dynamodb:UpdateItem',
  'dynamodb:deleteItem': 'dynamodb:DeleteItem',
  'events:putEvents': 'events:PutEvents',
};

function sdkPermission(call: string, taskArguments: Arguments, account: Account): RolePermission {
  const [service = '', operation = ''] = call.split(':');
  const iamPrefix = IAM_PREFIX_BY_SDK_SERVICE[service] ?? service;
  const actions = ACTIONS_BY_SDK_CALL[`${service}:${operation}`] ?? [
    `${iamPrefix}:${capitalize(operation)}`,
  ];
  return generated(actions, resourcesOf(iamPrefix, taskArguments, account));
}

function taskPermissions(state: JsonObject, account: Account): RolePermission[] {
  const resource = fixedText(state.Resource);
  if (resource === null) return [];
  if (LAMBDA_FUNCTION_PATTERN.test(resource)) {
    return [generated([INVOKE_FUNCTION], functionResources(resource, account))];
  }
  // An activity needs no permission: its workers ask Step Functions for the tasks
  if (!resource.startsWith(OPTIMIZED_PREFIX)) return [];

  const taskArguments = [state.Arguments, state.Parameters].find(isObject) ?? {};
  const [call = '', pattern] = resource
    .slice(resource.startsWith(SDK_PREFIX) ? SDK_PREFIX.length : OPTIMIZED_PREFIX.length)
    .split('.');
  if (resource.startsWith(SDK_PREFIX)) return [sdkPermission(call, taskArguments, account)];
  if (call === 'states:startExecution') {
    return nestedExecutionPermissions(taskArguments, pattern?.startsWith('sync') ?? false, account);
  }
  const action = OPTIMIZED_ACTIONS[call];
  const [service = '', operation = ''] = call.split(':');
  if (action === undefined) {
    return [
      {
        service: serviceName(service),
        actions: [`${service}:${capitalize(operation)}`],
        resources: [],
        isGenerated: false,
      },
    ];
  }
  return [generated([action], resourcesOf(service, taskArguments, account))];
}

/** A task with its own role makes its call with that role, which this one only takes on. */
function credentialsPermission(
  { Credentials: credentials }: JsonObject,
  { accountId }: Account,
): RolePermission | null {
  if (!isObject(credentials)) return null;
  return generated(
    ['sts:AssumeRole'],
    [arnOf(credentials.RoleArn, `arn:aws:iam::${accountId}:role/`)],
  );
}

function isDistributedMap(state: JsonObject): boolean {
  const processor = state.ItemProcessor;
  return (
    isObject(processor) &&
    isObject(processor.ProcessorConfig) &&
    processor.ProcessorConfig.Mode === 'DISTRIBUTED'
  );
}

function distributedMapPermissions(
  state: JsonObject,
  { region, accountId, stateMachineName }: RoleUsage,
): RolePermission[] {
  const prefix = `arn:aws:states:${region}:${accountId}`;
  const reader = isObject(state.ItemReader) ? fixedText(state.ItemReader.Resource) : null;
  return [
    generated(['states:StartExecution'], [`${prefix}:stateMachine:${stateMachineName}`]),
    generated(
      ['states:DescribeExecution', 'states:RedriveExecution', 'states:StopExecution'],
      [`${prefix}:execution:${stateMachineName}:*`, `${prefix}:execution:${stateMachineName}/*`],
    ),
    ...(reader ? [generated(['s3:GetObject', 's3:ListBucket'], [ANY_RESOURCE])] : []),
    ...(state.ResultWriter === undefined
      ? []
      : [
          generated(
            [
              's3:AbortMultipartUpload',
              's3:GetObject',
              's3:ListMultipartUploadParts',
              's3:PutObject',
            ],
            [ANY_RESOURCE],
          ),
        ]),
  ];
}

/** Every state of the definition, also those inside of Parallel and Map states. */
function statesOf(machine: unknown): JsonObject[] {
  if (!isObject(machine) || !isObject(machine.States)) return [];
  return Object.values(machine.States)
    .filter(isObject)
    .flatMap((state) => {
      const branches = Array.isArray(state.Branches) ? state.Branches : [];
      // "Iterator" is the older name of "ItemProcessor"
      const nested = [...branches, state.ItemProcessor, state.Iterator];
      return [state, ...nested.flatMap(statesOf)];
    });
}

function parseDefinition(definition: string): unknown {
  try {
    return JSON.parse(definition);
  } catch {
    return null;
  }
}

function kmsResource(kmsKeyId: string, { region, accountId }: Account): string {
  if (kmsKeyId.startsWith('arn:') && kmsKeyId.includes(':key/')) return kmsKeyId;
  // IAM takes no alias as a resource
  const key = kmsKeyId.includes('alias/') ? '*' : kmsKeyId;
  return `arn:aws:kms:${region}:${accountId}:key/${key}`;
}

/**
 * One entry per set of actions, with the resources of every call that needs them. The same action can
 * be generated for one call and not for another, and each keeps its own entry.
 */
function mergePermissions(permissions: readonly RolePermission[]): RolePermission[] {
  const merged = new Map<string, RolePermission>();
  for (const permission of permissions) {
    const key = [permission.isGenerated, ...permission.actions].join();
    const resources = [...(merged.get(key)?.resources ?? []), ...permission.resources];
    merged.set(key, {
      ...permission,
      resources: resources.includes(ANY_RESOURCE) ? [ANY_RESOURCE] : [...new Set(resources)],
    });
  }
  return [...merged.values()];
}

/** What a new execution role has to be allowed to do, read from the definition. */
export function rolePermissions(usage: RoleUsage): RolePermission[] {
  const calls = statesOf(parseDefinition(usage.definition)).flatMap((state) => {
    if (isDistributedMap(state)) return distributedMapPermissions(state, usage);
    if (state.Type !== 'Task') return [];
    return credentialsPermission(state, usage) ?? taskPermissions(state, usage);
  });
  return mergePermissions([
    ...calls,
    ...(usage.writesLogs ? [generated(LOG_ACTIONS, [ANY_RESOURCE])] : []),
    ...(usage.isTracingEnabled ? [generated(XRAY_ACTIONS, [ANY_RESOURCE])] : []),
    ...(usage.kmsKeyId === null
      ? []
      : [generated(KMS_ACTIONS, [kmsResource(usage.kmsKeyId, usage)])]),
  ]);
}

/** Whether a task of the definition calls the function, with or without a version or an alias. */
export function callsFunction(definition: string, functionName: string, account: Account): boolean {
  const [functionArn = ''] = functionResources(functionName, account);
  return statesOf(parseDefinition(definition)).some(
    (state) =>
      state.Type === 'Task' &&
      taskPermissions(state, account).some(
        ({ actions, resources }) =>
          actions.includes(INVOKE_FUNCTION) && resources.includes(functionArn),
      ),
  );
}

export function toStatements(permissions: readonly RolePermission[]): PermissionStatement[] {
  return permissions
    .filter(({ isGenerated }) => isGenerated)
    .map(({ actions, resources }) => ({ Effect: 'Allow', Action: actions, Resource: resources }));
}
