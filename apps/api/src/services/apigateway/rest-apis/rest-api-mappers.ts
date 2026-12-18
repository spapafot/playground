import type {
  Account,
  Integration,
  Method,
  Resource,
  RestApi,
  SecurityPolicy,
  Stage,
} from '@aws-sdk/client-api-gateway';

const LAMBDA_URI_PREFIX_PATTERN =
  /^arn:aws[a-z-]*:apigateway:[a-z0-9-]+:lambda:path\/[^/]+\/functions\//;
const LAMBDA_URI_SUFFIX = '/invocations';
const LAMBDA_API_VERSION = '2015-03-31';
const ARN_SEPARATOR = ':';
const REGION_ARN_INDEX = 3;
const ROOT_PATH = '/';
export const SUCCESS_STATUS_CODE = '200';
export const JSON_CONTENT_TYPE = 'application/json';
export const EMPTY_MODEL = 'Empty';
/** The request template the console gives a mock integration, so it answers 200. */
const MOCK_REQUEST_TEMPLATE = '{"statusCode": 200}';
const LAMBDA_INVOKE_METHOD = 'POST';

export type RestIntegrationKind = 'lambda' | 'http' | 'mock' | 'aws' | 'other';

export interface RestApiSummary {
  id: string;
  name: string;
  description: string | null;
  createdDate: string | null;
  /** REGIONAL, EDGE or PRIVATE. */
  endpointType: string | null;
  securityPolicy: string | null;
  apiStatus: string | null;
}

export interface RestApiDetail extends RestApiSummary {
  rootResourceId: string | null;
  ipAddressType: string | null;
  apiKeySource: string | null;
}

export interface RestIntegrationSummary {
  /** AWS_PROXY, AWS, HTTP_PROXY, HTTP or MOCK. */
  type: string;
  kind: RestIntegrationKind;
  proxy: boolean;
  /** Method API Gateway uses to call the backend. */
  httpMethod: string | null;
  uri: string | null;
  /** The function a Lambda integration invokes. */
  functionArn: string | null;
  timeoutInMillis: number | null;
  passthroughBehavior: string | null;
  requestTemplates: Record<string, string>;
}

export interface RestMethodSummary {
  httpMethod: string;
  authorizationType: string;
  apiKeyRequired: boolean;
  integration: RestIntegrationSummary | null;
}

export interface RestMethodDetail extends RestMethodSummary {
  operationName: string | null;
  requestValidatorId: string | null;
  requestParameters: Record<string, boolean>;
  methodResponseStatusCodes: string[];
  integrationResponseStatusCodes: string[];
}

export interface RestResource {
  id: string;
  parentId: string | null;
  pathPart: string | null;
  path: string;
  methods: RestMethodSummary[];
}

export interface RestStage {
  name: string;
  deploymentId: string | null;
  description: string | null;
  createdDate: string | null;
  lastUpdatedDate: string | null;
  invokeUrl: string;
}

export interface CreateRestApiInput {
  name: string;
  description?: string;
  endpointType: 'REGIONAL' | 'EDGE' | 'PRIVATE';
  ipAddressType: 'ipv4' | 'dualstack';
  securityPolicy?: SecurityPolicy;
}

export type MethodIntegrationInput =
  | { type: 'lambda'; functionArn: string; proxy: boolean; grantPermission: boolean }
  | { type: 'http'; method: string; url: string; proxy: boolean }
  | { type: 'mock' };

export interface CreateMethodInput {
  httpMethod: string;
  integration: MethodIntegrationInput;
}

export interface TestInvokeInput {
  pathWithQueryString?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface TestInvokeResult {
  status: number | null;
  body: string;
  headers: Record<string, string>;
  log: string;
  latency: number | null;
}

export interface DeployInput {
  stageName: string;
  stageDescription?: string;
  description?: string;
}

export interface AccountSettings {
  throttling: { burstLimit: number | null; rateLimit: number | null };
}

export function toAccountSettings(account: Pick<Account, 'throttleSettings'>): AccountSettings {
  return {
    throttling: {
      burstLimit: account.throttleSettings?.burstLimit ?? null,
      rateLimit: account.throttleSettings?.rateLimit ?? null,
    },
  };
}

function toIsoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function emptyToNull(value: string | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

/** arn:aws:apigateway:<region>:lambda:path/2015-03-31/functions/<function arn>/invocations */
export function toLambdaIntegrationUri(functionArn: string): string {
  const region = functionArn.split(ARN_SEPARATOR)[REGION_ARN_INDEX] ?? '';
  return `arn:aws:apigateway:${region}:lambda:path/${LAMBDA_API_VERSION}/functions/${functionArn}${LAMBDA_URI_SUFFIX}`;
}

export function functionArnFromIntegrationUri(uri: string | undefined): string | null {
  if (!uri || !LAMBDA_URI_PREFIX_PATTERN.test(uri) || !uri.endsWith(LAMBDA_URI_SUFFIX)) {
    return null;
  }
  return uri.replace(LAMBDA_URI_PREFIX_PATTERN, '').slice(0, -LAMBDA_URI_SUFFIX.length);
}

function restIntegrationKind(type: string, functionArn: string | null): RestIntegrationKind {
  if (functionArn && (type === 'AWS_PROXY' || type === 'AWS')) return 'lambda';
  if (type === 'HTTP_PROXY' || type === 'HTTP') return 'http';
  if (type === 'MOCK') return 'mock';
  if (type === 'AWS') return 'aws';
  return 'other';
}

export function toRestIntegrationSummary(integration: Integration): RestIntegrationSummary {
  const type = integration.type ?? '';
  const functionArn = functionArnFromIntegrationUri(integration.uri);
  return {
    type,
    kind: restIntegrationKind(type, functionArn),
    proxy: type.endsWith('_PROXY'),
    httpMethod: emptyToNull(integration.httpMethod),
    uri: emptyToNull(integration.uri),
    functionArn,
    timeoutInMillis: integration.timeoutInMillis ?? null,
    passthroughBehavior: emptyToNull(integration.passthroughBehavior),
    requestTemplates: integration.requestTemplates ?? {},
  };
}

export function toRestMethodSummary(method: Method): RestMethodSummary {
  return {
    httpMethod: method.httpMethod ?? '',
    authorizationType: method.authorizationType ?? 'NONE',
    apiKeyRequired: method.apiKeyRequired ?? false,
    integration: method.methodIntegration
      ? toRestIntegrationSummary(method.methodIntegration)
      : null,
  };
}

export function toRestMethodDetail(method: Method): RestMethodDetail {
  return {
    ...toRestMethodSummary(method),
    operationName: emptyToNull(method.operationName),
    requestValidatorId: emptyToNull(method.requestValidatorId),
    requestParameters: method.requestParameters ?? {},
    methodResponseStatusCodes: Object.keys(method.methodResponses ?? {}).sort(),
    integrationResponseStatusCodes: Object.keys(
      method.methodIntegration?.integrationResponses ?? {},
    ).sort(),
  };
}

export function toRestResource(resource: Resource): RestResource {
  return {
    id: resource.id ?? '',
    parentId: resource.parentId ?? null,
    pathPart: resource.pathPart ?? null,
    path: resource.path ?? ROOT_PATH,
    methods: Object.values(resource.resourceMethods ?? {})
      .map(toRestMethodSummary)
      .sort((first, second) => first.httpMethod.localeCompare(second.httpMethod)),
  };
}

export function toRestApiSummary(api: RestApi): RestApiSummary {
  return {
    id: api.id ?? '',
    name: api.name ?? '',
    description: emptyToNull(api.description),
    createdDate: toIsoDate(api.createdDate),
    endpointType: api.endpointConfiguration?.types?.[0] ?? null,
    securityPolicy: emptyToNull(api.securityPolicy),
    apiStatus: emptyToNull(api.apiStatus),
  };
}

export function toRestApiDetail(api: RestApi): RestApiDetail {
  return {
    ...toRestApiSummary(api),
    rootResourceId: emptyToNull(api.rootResourceId),
    ipAddressType: emptyToNull(api.endpointConfiguration?.ipAddressType),
    apiKeySource: emptyToNull(api.apiKeySource),
  };
}

/** The emulator serves a REST API stage at <endpoint>/_aws/execute-api/<api id>/<stage>. */
export function restStageInvokeUrl(executeApiBaseUrl: string, apiId: string, stageName: string) {
  return `${executeApiBaseUrl}/${apiId}/${stageName}`;
}

export function toRestStage(stage: Stage, invokeUrl: string): RestStage {
  return {
    name: stage.stageName ?? '',
    deploymentId: emptyToNull(stage.deploymentId),
    description: emptyToNull(stage.description),
    createdDate: toIsoDate(stage.createdDate),
    lastUpdatedDate: toIsoDate(stage.lastUpdatedDate),
    invokeUrl,
  };
}

export function toPutIntegrationInput(integration: MethodIntegrationInput, httpMethod: string) {
  if (integration.type === 'lambda') {
    return {
      type: integration.proxy ? 'AWS_PROXY' : 'AWS',
      integrationHttpMethod: LAMBDA_INVOKE_METHOD,
      uri: toLambdaIntegrationUri(integration.functionArn),
    } as const;
  }
  if (integration.type === 'http') {
    return {
      type: integration.proxy ? 'HTTP_PROXY' : 'HTTP',
      integrationHttpMethod: integration.method || httpMethod,
      uri: integration.url,
    } as const;
  }
  return {
    type: 'MOCK',
    requestTemplates: { [JSON_CONTENT_TYPE]: MOCK_REQUEST_TEMPLATE },
  } as const;
}

export function isProxyIntegration(integration: MethodIntegrationInput): boolean {
  return integration.type !== 'mock' && integration.proxy;
}

/** The ARN tagging calls take for a REST API; API Gateway ARNs have no account ID. */
export function restApiArn(region: string, restApiId: string): string {
  return `arn:aws:apigateway:${region}::/restapis/${restApiId}`;
}
