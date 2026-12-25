import { functionApiPath } from './lambda-api';
import type {
  EventSourceMapping,
  FunctionAlias,
  FunctionCode,
  FunctionConfiguration,
  FunctionDetail,
  FunctionPolicy,
  FunctionSummary,
  InvocationResult,
} from './lambda-types';

export const ACCOUNT_ID = '000000000000';
const FUNCTION_ARN_PREFIX = `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:function`;
export const LAST_MODIFIED = '2026-11-14T10:00:00.000Z';
export const REQUEST_ID = '9f7b644c-1712-4800-9a63-3ad9bacd1e6c';

/** The API URL the web app calls for a function, for mockApi keys. */
export function functionApiUrl(functionName: string, suffix = ''): string {
  return `/api${functionApiPath(functionName)}${suffix}`;
}

export function functionArn(functionName: string): string {
  return `${FUNCTION_ARN_PREFIX}:${functionName}`;
}

export function roleArn(roleName: string): string {
  return `arn:aws:iam::${ACCOUNT_ID}:role/service-role/${roleName}`;
}

export function queueArn(queueName: string): string {
  return `arn:aws:sqs:us-east-1:${ACCOUNT_ID}:${queueName}`;
}

export function createFunctionSummary(
  functionName: string,
  overrides: Partial<FunctionSummary> = {},
): FunctionSummary {
  return {
    functionName,
    functionArn: functionArn(functionName),
    runtime: 'nodejs22.x',
    description: '',
    packageType: 'Zip',
    lastModified: LAST_MODIFIED,
    handler: 'index.handler',
    architectures: ['x86_64'],
    memorySize: 128,
    timeout: 3,
    codeSize: 263,
    role: roleArn(`${functionName}-role-abc12345`),
    ...overrides,
  };
}

export function createFunctionConfiguration(
  functionName: string,
  overrides: Partial<FunctionConfiguration> = {},
): FunctionConfiguration {
  return {
    ...createFunctionSummary(functionName),
    version: '$LATEST',
    codeSha256: 'AHUBQJ3o8llK1mvAms/XhXNozeGWdn1lJvTiOdvqpQc=',
    ephemeralStorageSize: 512,
    environment: {},
    state: 'Active',
    stateReason: null,
    lastUpdateStatus: 'Successful',
    lastUpdateStatusReason: null,
    revisionId: 'e85d5ca1-f4b1-460d-a53f-17b386aa8114',
    logGroup: `/aws/lambda/${functionName}`,
    logFormat: 'Text',
    kmsKeyArn: null,
    applicationLogLevel: null,
    systemLogLevel: null,
    snapStart: 'None',
    tracingMode: 'PassThrough',
    layers: [],
    vpc: null,
    fileSystems: [],
    durable: null,
    tenantIsolationMode: null,
    capacityProviderArn: null,
    runtimeVersionArn: null,
    ...overrides,
  };
}

export function createFunctionDetail(
  functionName: string,
  overrides: Partial<FunctionDetail> = {},
): FunctionDetail {
  return { ...createFunctionConfiguration(functionName), functionUrl: null, ...overrides };
}

export const NODE_HANDLER_CODE = [
  'export const handler = async (event) => {',
  '  // TODO implement',
  '  const response = {',
  '    statusCode: 200,',
  "    body: JSON.stringify('Hello from Lambda!'),",
  '  };',
  '  return response;',
  '};',
  '',
].join('\n');

export function createFunctionCode(overrides: Partial<FunctionCode> = {}): FunctionCode {
  return {
    files: [{ path: 'index.mjs', content: NODE_HANDLER_CODE, size: NODE_HANDLER_CODE.length }],
    omittedFiles: [],
    editable: true,
    unavailableReason: null,
    sourceKmsKeyArn: null,
    codeSha256: 'AHUBQJ3o8llK1mvAms/XhXNozeGWdn1lJvTiOdvqpQc=',
    ...overrides,
  };
}

export function createInvocationResult(
  overrides: Partial<InvocationResult> = {},
): InvocationResult {
  return {
    statusCode: 200,
    functionError: null,
    payload: '{"statusCode":200,"body":"\\"Hello from Lambda!\\""}',
    logTail: [
      `START RequestId: ${REQUEST_ID} Version: $LATEST`,
      'hello log',
      `END RequestId: ${REQUEST_ID}`,
      `REPORT RequestId: ${REQUEST_ID}\tDuration: 4.47 ms\tBilled Duration: 5 ms\tMemory Size: 128 MB`,
      '',
    ].join('\n'),
    executedVersion: '$LATEST',
    requestId: REQUEST_ID,
    report: {
      requestId: REQUEST_ID,
      durationMs: 4.47,
      billedDurationMs: 5,
      memorySizeMb: 128,
      maxMemoryUsedMb: null,
      initDurationMs: null,
    },
    ...overrides,
  };
}

export function createEventSourceMapping(
  queueName: string,
  overrides: Partial<EventSourceMapping> = {},
): EventSourceMapping {
  const uuid = `uuid-${queueName}`;
  return {
    uuid,
    eventSourceMappingArn: `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:event-source-mapping:${uuid}`,
    eventSourceArn: queueArn(queueName),
    functionArn: functionArn('my-function'),
    state: 'Enabled',
    stateTransitionReason: 'USER_INITIATED',
    batchSize: 10,
    maximumBatchingWindowInSeconds: 0,
    maximumConcurrency: null,
    reportBatchItemFailures: false,
    filterPatterns: [],
    lastModified: LAST_MODIFIED,
    lastProcessingResult: null,
    kmsKeyArn: null,
    metricsEnabled: false,
    provisionedPollers: null,
    startingPosition: null,
    maximumRetryAttempts: null,
    maximumRecordAgeInSeconds: null,
    bisectBatchOnFunctionError: null,
    parallelizationFactor: null,
    tumblingWindowInSeconds: null,
    onFailureDestinationArn: null,
    topic: null,
    consumerGroupId: null,
    queue: null,
    ...overrides,
  };
}

export function createFunctionAlias(
  functionName: string,
  aliasName: string,
  overrides: Partial<FunctionAlias> = {},
): FunctionAlias {
  return {
    name: aliasName,
    aliasArn: `${functionArn(functionName)}:${aliasName}`,
    functionVersion: '1',
    description: '',
    additionalVersionWeights: {},
    revisionId: 'f8fc15cd-ed25-4ce9-aeb1-401a264505f7',
    ...overrides,
  };
}

export function createFunctionVersion(
  functionName: string,
  version: string,
  overrides: Partial<FunctionConfiguration> = {},
): FunctionConfiguration {
  return createFunctionConfiguration(functionName, {
    version,
    functionArn: `${functionArn(functionName)}:${version}`,
    ...overrides,
  });
}

export function createFunctionPolicy(overrides: Partial<FunctionPolicy> = {}): FunctionPolicy {
  return { document: null, statements: [], revisionId: null, ...overrides };
}

/** The answers the function page needs on every tab, for mockApi. */
export function functionPageRoutes(detail: FunctionDetail, code = createFunctionCode()) {
  const { functionName } = detail;
  return {
    [functionApiUrl(functionName)]: { body: { function: detail } },
    [functionApiUrl(functionName, '/event-source-mappings')]: {
      body: { eventSourceMappings: [] },
    },
    [functionApiUrl(functionName, '/code')]: { body: { code } },
    [functionApiUrl(functionName, '/push-triggers')]: { body: { pushTriggers: [] } },
    [functionApiUrl(functionName, '/layers')]: { body: { layers: [] } },
    [functionApiUrl(functionName, '/shareable-test-events')]: { body: { events: [] } },
    [functionApiUrl(functionName, '/runtime-management')]: {
      body: { runtimeManagement: { updateRuntimeOn: 'Auto', runtimeVersionArn: null } },
    },
  };
}
