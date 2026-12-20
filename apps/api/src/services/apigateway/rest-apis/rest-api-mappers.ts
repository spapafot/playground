import type {
  Account,
  Integration,
  IntegrationResponse,
  Method,
  MethodResponse,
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
const VPC_LINK_CONNECTION = 'VPC_LINK';
const RESPONSE_HEADER_PREFIX = 'method.response.header.';

export type RestIntegrationKind = 'lambda' | 'http' | 'vpc-link' | 'mock' | 'aws' | 'other';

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
  disableExecuteApiEndpoint: boolean;
  /** Smallest answer body in bytes that API Gateway compresses; null when compression is off. */
  minimumCompressionSize: number | null;
  binaryMediaTypes: string[];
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
  /** integration.request.<location>.<name> mapped from a method request value or a 'literal'. */
  requestParameters: Record<string, string>;
  /** INTERNET or VPC_LINK. */
  connectionType: string | null;
  /** The VPC link a VPC_LINK integration goes through. */
  connectionId: string | null;
  /** The role an AWS service integration assumes. */
  credentials: string | null;
  contentHandling: string | null;
}

export interface RestMethodSummary {
  httpMethod: string;
  authorizationType: string;
  apiKeyRequired: boolean;
  integration: RestIntegrationSummary | null;
}

export interface RestMethodResponse {
  statusCode: string;
  /** Response header name to whether it is required. */
  headers: Record<string, boolean>;
  /** Content type to model name. */
  models: Record<string, string>;
}

export interface RestIntegrationResponse {
  /** The method response status code this response maps to. */
  statusCode: string;
  /** The backend error or status regex; null for the default response. */
  selectionPattern: string | null;
  contentHandling: string | null;
  /** Method response header name to its mapping value, such as 'literal' or integration.response.header.X. */
  headerMappings: Record<string, string>;
  /** Content type to mapping template. */
  templates: Record<string, string>;
}

export interface RestMethodDetail extends RestMethodSummary {
  operationName: string | null;
  requestValidatorId: string | null;
  /** What the validator checks; NONE until the service looks the validator up. */
  requestValidator: 'NONE' | 'BODY' | 'PARAMETERS' | 'BODY_AND_PARAMETERS';
  authorizerId: string | null;
  authorizationScopes: string[];
  requestParameters: Record<string, boolean>;
  requestModels: Record<string, string>;
  methodResponses: RestMethodResponse[];
  integrationResponses: RestIntegrationResponse[];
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
  /** Copies the resources, methods and settings of this REST API. */
  cloneFrom?: string;
}

export type AwsActionType = 'action' | 'path';

export type MethodIntegrationInput =
  | { type: 'lambda'; functionArn: string; proxy: boolean; grantPermission: boolean }
  | { type: 'http'; method: string; url: string; proxy: boolean }
  | { type: 'mock' }
  | {
      type: 'aws';
      service: string;
      /** Prefixed to the service host, for example the bucket of some S3 calls. */
      subdomain: string;
      method: string;
      actionType: AwsActionType;
      /** An action name such as SendMessage, or a path override. */
      actionValue: string;
      /** The role API Gateway assumes to call the service. */
      roleArn: string;
    }
  | { type: 'vpc-link'; method: string; url: string; proxy: boolean; vpcLinkId: string };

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
  /** The role API Gateway assumes to write CloudWatch logs. */
  cloudwatchRoleArn: string | null;
  features: string[];
  apiKeyVersion: string | null;
}

export function toAccountSettings(account: Account): AccountSettings {
  return {
    throttling: {
      burstLimit: account.throttleSettings?.burstLimit ?? null,
      rateLimit: account.throttleSettings?.rateLimit ?? null,
    },
    cloudwatchRoleArn: account.cloudwatchRoleArn || null,
    features: account.features ?? [],
    apiKeyVersion: account.apiKeyVersion ?? null,
  };
}

export function toIsoDate(date: Date | undefined): string | null {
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

function restIntegrationKind(
  integration: Integration,
  functionArn: string | null,
): RestIntegrationKind {
  const type = integration.type ?? '';
  if (functionArn && (type === 'AWS_PROXY' || type === 'AWS')) return 'lambda';
  if (type === 'HTTP_PROXY' || type === 'HTTP') {
    return integration.connectionType === VPC_LINK_CONNECTION ? 'vpc-link' : 'http';
  }
  if (type === 'MOCK') return 'mock';
  if (type === 'AWS') return 'aws';
  return 'other';
}

export function toRestIntegrationSummary(integration: Integration): RestIntegrationSummary {
  const type = integration.type ?? '';
  const functionArn = functionArnFromIntegrationUri(integration.uri);
  return {
    type,
    kind: restIntegrationKind(integration, functionArn),
    proxy: type.endsWith('_PROXY'),
    httpMethod: emptyToNull(integration.httpMethod),
    uri: emptyToNull(integration.uri),
    functionArn,
    timeoutInMillis: integration.timeoutInMillis ?? null,
    passthroughBehavior: emptyToNull(integration.passthroughBehavior),
    requestTemplates: integration.requestTemplates ?? {},
    requestParameters: integration.requestParameters ?? {},
    connectionType: emptyToNull(integration.connectionType),
    connectionId: emptyToNull(integration.connectionId),
    credentials: emptyToNull(integration.credentials),
    contentHandling: emptyToNull(integration.contentHandling),
  };
}

function byStatusCode(first: { statusCode: string }, second: { statusCode: string }): number {
  return first.statusCode.localeCompare(second.statusCode);
}

/** Response parameters arrive as method.response.header.<name>; the console shows the name. */
function responseHeaderName(parameter: string): string {
  return parameter.startsWith(RESPONSE_HEADER_PREFIX)
    ? parameter.slice(RESPONSE_HEADER_PREFIX.length)
    : parameter;
}

function toHeaderRecord<Value>(
  parameters: Record<string, Value> | undefined,
): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(parameters ?? {}).map(([parameter, value]) => [
      responseHeaderName(parameter),
      value,
    ]),
  );
}

export function toRestMethodResponse(response: MethodResponse): RestMethodResponse {
  return {
    statusCode: response.statusCode ?? '',
    headers: toHeaderRecord(response.responseParameters),
    models: response.responseModels ?? {},
  };
}

export function toRestIntegrationResponse(response: IntegrationResponse): RestIntegrationResponse {
  return {
    statusCode: response.statusCode ?? '',
    selectionPattern: emptyToNull(response.selectionPattern),
    contentHandling: emptyToNull(response.contentHandling),
    headerMappings: toHeaderRecord(response.responseParameters),
    templates: response.responseTemplates ?? {},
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
    requestValidator: 'NONE',
    authorizerId: emptyToNull(method.authorizerId),
    authorizationScopes: method.authorizationScopes ?? [],
    requestParameters: method.requestParameters ?? {},
    requestModels: method.requestModels ?? {},
    methodResponses: Object.values(method.methodResponses ?? {})
      .map(toRestMethodResponse)
      .sort(byStatusCode),
    integrationResponses: Object.values(method.methodIntegration?.integrationResponses ?? {})
      .map(toRestIntegrationResponse)
      .sort(byStatusCode),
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
    disableExecuteApiEndpoint: api.disableExecuteApiEndpoint ?? false,
    minimumCompressionSize: api.minimumCompressionSize ?? null,
    binaryMediaTypes: api.binaryMediaTypes ?? [],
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

/**
 * arn:aws:apigateway:<region>:[<subdomain>.]<service>:action/<action> or :path/<path>, the URI
 * of an AWS service integration.
 */
export function toAwsServiceIntegrationUri(
  region: string,
  input: Pick<
    Extract<MethodIntegrationInput, { type: 'aws' }>,
    'service' | 'subdomain' | 'actionType' | 'actionValue'
  >,
): string {
  const host = input.subdomain ? `${input.subdomain}.${input.service}` : input.service;
  return `arn:aws:apigateway:${region}:${host}:${input.actionType}/${input.actionValue}`;
}

export function toPutIntegrationInput(
  integration: MethodIntegrationInput,
  httpMethod: string,
  region: string,
) {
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
  if (integration.type === 'vpc-link') {
    return {
      type: integration.proxy ? 'HTTP_PROXY' : 'HTTP',
      integrationHttpMethod: integration.method || httpMethod,
      uri: integration.url,
      connectionType: VPC_LINK_CONNECTION,
      connectionId: integration.vpcLinkId,
    } as const;
  }
  if (integration.type === 'aws') {
    return {
      type: 'AWS',
      integrationHttpMethod: integration.method,
      uri: toAwsServiceIntegrationUri(region, integration),
      credentials: integration.roleArn,
    } as const;
  }
  return {
    type: 'MOCK',
    requestTemplates: { [JSON_CONTENT_TYPE]: MOCK_REQUEST_TEMPLATE },
  } as const;
}

export function isProxyIntegration(integration: MethodIntegrationInput): boolean {
  if (integration.type === 'mock' || integration.type === 'aws') return false;
  return integration.proxy;
}

/** The ARN tagging calls take for a REST API; API Gateway ARNs have no account ID. */
export function restApiArn(region: string, restApiId: string): string {
  return `arn:aws:apigateway:${region}::/restapis/${restApiId}`;
}
