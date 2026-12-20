import type {
  ApiProtocol,
  ApiSummary,
  HttpApiDetail,
  HttpIntegration,
  HttpRoute,
  HttpStage,
  RestApiDetail,
  RestMethodDetail,
  RestMethodSummary,
  RestResource,
  RestStage,
} from './apigateway-types';
import type { LambdaFunctionOption } from '../../components/lambda-function-options';

export const CREATED_DATE = '2026-11-14T10:00:00.000Z';
export const EXECUTE_API_BASE = 'https://127.0.0.1:9297/_aws/execute-api';
export const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';
export const LAMBDA_INTEGRATION_URI = `arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/${FUNCTION_ARN}/invocations`;

export const lambdaFunctionOptions: LambdaFunctionOption[] = [
  { functionName: 'orders-handler', functionArn: FUNCTION_ARN, runtime: 'nodejs22.x' },
  {
    functionName: 'reports',
    functionArn: 'arn:aws:lambda:us-east-1:000000000000:function:reports',
    runtime: 'python3.13',
  },
];

export function createApiSummary(
  name: string,
  protocol: ApiProtocol = 'HTTP',
  overrides: Partial<ApiSummary> = {},
): ApiSummary {
  const isRest = protocol === 'REST';
  return {
    id: `${name.replace(/[^a-z0-9]/g, '').slice(0, 6)}id01`,
    name,
    description: null,
    protocol,
    endpointType: 'REGIONAL',
    createdDate: CREATED_DATE,
    securityPolicy: isRest ? 'TLS_1_0' : null,
    apiStatus: isRest ? 'AVAILABLE' : null,
    ...overrides,
  };
}

export function createHttpApiDetail(overrides: Partial<HttpApiDetail> = {}): HttpApiDetail {
  const id = overrides.id ?? 'a1b2c3d4e5';
  return {
    id,
    name: 'orders-api',
    description: null,
    protocol: 'HTTP',
    createdDate: CREATED_DATE,
    apiEndpoint: `${EXECUTE_API_BASE}/${id}`,
    ipAddressType: 'ipv4',
    disableExecuteApiEndpoint: false,
    cors: null,
    ...overrides,
  };
}

export function createHttpRoute(overrides: Partial<HttpRoute> = {}): HttpRoute {
  const method = overrides.method === undefined ? 'GET' : overrides.method;
  const path = overrides.path ?? '/orders';
  return {
    id: 'route01',
    routeKey: method ? `${method} ${path}` : path,
    method,
    path,
    integrationId: 'integ01',
    authorizationType: 'NONE',
    authorizerId: null,
    authorizationScopes: [],
    ...overrides,
  };
}

export function createLambdaIntegration(overrides: Partial<HttpIntegration> = {}): HttpIntegration {
  return {
    id: 'integ01',
    kind: 'lambda',
    integrationType: 'AWS_PROXY',
    uri: FUNCTION_ARN,
    functionName: 'orders-handler',
    method: 'POST',
    payloadFormatVersion: '2.0',
    timeoutInMillis: 30000,
    description: null,
    ...overrides,
  };
}

export function createHttpUrlIntegration(
  overrides: Partial<HttpIntegration> = {},
): HttpIntegration {
  return {
    id: 'integ02',
    kind: 'http',
    integrationType: 'HTTP_PROXY',
    uri: 'https://example.com',
    functionName: null,
    method: 'ANY',
    payloadFormatVersion: '1.0',
    timeoutInMillis: 30000,
    description: null,
    ...overrides,
  };
}

export function createHttpStage(overrides: Partial<HttpStage> = {}): HttpStage {
  const name = overrides.name ?? '$default';
  return {
    name,
    autoDeploy: true,
    deploymentId: 'dep001',
    description: null,
    createdDate: CREATED_DATE,
    lastUpdatedDate: CREATED_DATE,
    lastDeploymentStatusMessage: null,
    invokeUrl:
      name === '$default'
        ? `${EXECUTE_API_BASE}/a1b2c3d4e5`
        : `${EXECUTE_API_BASE}/a1b2c3d4e5/${name}`,
    defaultRouteSettings: {
      throttlingBurstLimit: null,
      throttlingRateLimit: null,
      detailedMetricsEnabled: false,
    },
    routeSettings: [],
    accessLog: null,
    ...overrides,
  };
}

export function createRestApiDetail(overrides: Partial<RestApiDetail> = {}): RestApiDetail {
  return {
    id: 'r1s2t3u4v5',
    name: 'pets-api',
    description: null,
    createdDate: CREATED_DATE,
    endpointType: 'REGIONAL',
    securityPolicy: 'TLS_1_0',
    apiStatus: 'AVAILABLE',
    rootResourceId: 'root01',
    ipAddressType: 'ipv4',
    apiKeySource: 'HEADER',
    disableExecuteApiEndpoint: false,
    minimumCompressionSize: null,
    binaryMediaTypes: [],
    ...overrides,
  };
}

const INTEGRATION_DEFAULTS = {
  requestParameters: {},
  connectionType: 'INTERNET',
  connectionId: null,
  credentials: null,
  contentHandling: null,
};

export function createLambdaProxyMethod(
  overrides: Partial<RestMethodSummary> = {},
): RestMethodSummary {
  return {
    httpMethod: 'GET',
    authorizationType: 'NONE',
    apiKeyRequired: false,
    integration: {
      type: 'AWS_PROXY',
      kind: 'lambda',
      proxy: true,
      httpMethod: 'POST',
      uri: LAMBDA_INTEGRATION_URI,
      functionArn: FUNCTION_ARN,
      timeoutInMillis: 29000,
      passthroughBehavior: 'WHEN_NO_MATCH',
      requestTemplates: {},
      ...INTEGRATION_DEFAULTS,
    },
    ...overrides,
  };
}

export function createMockMethod(overrides: Partial<RestMethodSummary> = {}): RestMethodSummary {
  return {
    httpMethod: 'GET',
    authorizationType: 'NONE',
    apiKeyRequired: false,
    integration: {
      type: 'MOCK',
      kind: 'mock',
      proxy: false,
      httpMethod: null,
      uri: null,
      functionArn: null,
      timeoutInMillis: 29000,
      passthroughBehavior: 'WHEN_NO_MATCH',
      requestTemplates: { 'application/json': '{"statusCode": 200}' },
      ...INTEGRATION_DEFAULTS,
    },
    ...overrides,
  };
}

export function createRestMethodDetail(
  method: RestMethodSummary = createLambdaProxyMethod(),
  overrides: Partial<RestMethodDetail> = {},
): RestMethodDetail {
  const isProxy = method.integration?.proxy ?? false;
  return {
    ...method,
    operationName: null,
    requestValidatorId: null,
    requestValidator: 'NONE',
    authorizerId: null,
    authorizationScopes: [],
    requestParameters: {},
    requestModels: {},
    methodResponses: isProxy
      ? []
      : [{ statusCode: '200', headers: {}, models: { 'application/json': 'Empty' } }],
    integrationResponses: isProxy
      ? []
      : [
          {
            statusCode: '200',
            selectionPattern: null,
            contentHandling: null,
            headerMappings: {},
            templates: {},
          },
        ],
    ...overrides,
  };
}

export function createRestResources(): RestResource[] {
  return [
    { id: 'root01', parentId: null, pathPart: null, path: '/', methods: [] },
    {
      id: 'pets01',
      parentId: 'root01',
      pathPart: 'pets',
      path: '/pets',
      methods: [createLambdaProxyMethod()],
    },
    {
      id: 'pet001',
      parentId: 'pets01',
      pathPart: '{petId}',
      path: '/pets/{petId}',
      methods: [createMockMethod()],
    },
  ];
}

export function createRestStage(overrides: Partial<RestStage> = {}): RestStage {
  const name = overrides.name ?? 'prod';
  return {
    name,
    deploymentId: 'dep001',
    description: null,
    createdDate: CREATED_DATE,
    lastUpdatedDate: CREATED_DATE,
    invokeUrl: `${EXECUTE_API_BASE}/r1s2t3u4v5/${name}`,
    ...overrides,
  };
}
