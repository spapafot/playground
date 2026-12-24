/** Mirrors the DTOs of apps/api/src/services/apigateway. */

export type ApiProtocol = 'HTTP' | 'WEBSOCKET' | 'REST';
export type IpAddressType = 'ipv4' | 'dualstack';
export type RestEndpointType = 'REGIONAL' | 'EDGE' | 'PRIVATE';

export interface ApiSummary {
  id: string;
  name: string;
  description: string | null;
  protocol: ApiProtocol;
  endpointType: string | null;
  createdDate: string | null;
  securityPolicy: string | null;
  apiStatus: string | null;
}

export interface HttpCors {
  allowOrigins: string[];
  allowHeaders: string[];
  allowMethods: string[];
  exposeHeaders: string[];
  /** Seconds; null when not set. */
  maxAge: number | null;
  allowCredentials: boolean;
}

export interface HttpApiDetail {
  id: string;
  name: string;
  description: string | null;
  protocol: 'HTTP' | 'WEBSOCKET';
  createdDate: string | null;
  apiEndpoint: string | null;
  ipAddressType: string | null;
  disableExecuteApiEndpoint: boolean;
  /** Null when the API has no CORS configuration. */
  cors: HttpCors | null;
}

export interface CorsInput {
  allowOrigins: string[];
  allowHeaders: string[];
  allowMethods: string[];
  exposeHeaders: string[];
  maxAge: number;
  allowCredentials: boolean;
}

type CorsLists = Pick<
  CorsInput,
  'allowOrigins' | 'allowHeaders' | 'allowMethods' | 'exposeHeaders'
>;

/** Only the settings that change. */
export type CorsChanges = Partial<CorsInput> & {
  /** The lists that the form was opened with: what changed elsewhere since then stays. */
  loaded?: CorsLists;
};

export interface ReimportInput {
  body: string;
  failOnWarnings: boolean;
}

export interface ReimportResult {
  api: HttpApiDetail;
  warnings: string[];
}

export interface HttpRouteSettings {
  throttlingBurstLimit: number | null;
  throttlingRateLimit: number | null;
  detailedMetricsEnabled: boolean;
}

export interface HttpRouteSettingsEntry extends HttpRouteSettings {
  routeKey: string;
}

export interface ThrottlingLimits {
  burstLimit: number;
  rateLimit: number;
}

export interface RouteSettingsInput {
  /** The limits to change, or null to turn throttling off. What is left out stays. */
  throttling?: Partial<ThrottlingLimits> | null;
  detailedMetricsEnabled?: boolean;
  /** Whether throttling was on; the API refuses new limits when it is the other way by now. */
  loaded?: { throttling: boolean };
}

export interface AccountSettings {
  throttling: { burstLimit: number | null; rateLimit: number | null };
  /** The role API Gateway assumes to write CloudWatch logs. */
  cloudwatchRoleArn: string | null;
  features: string[];
  apiKeyVersion: string | null;
}

export interface HttpRoute {
  id: string;
  routeKey: string;
  /** Null for the $default route. */
  method: string | null;
  path: string;
  integrationId: string | null;
  /** NONE, AWS_IAM, JWT or CUSTOM (a Lambda authorizer). */
  authorizationType: string;
  authorizerId: string | null;
  /** Scopes a JWT must hold to call the route. */
  authorizationScopes: string[];
}

export type IntegrationKind = 'lambda' | 'http' | 'other';

export interface HttpIntegration {
  id: string;
  kind: IntegrationKind;
  integrationType: string;
  uri: string | null;
  functionName: string | null;
  method: string | null;
  payloadFormatVersion: string | null;
  timeoutInMillis: number | null;
  description: string | null;
}

export interface HttpStage {
  name: string;
  autoDeploy: boolean;
  deploymentId: string | null;
  description: string | null;
  createdDate: string | null;
  lastUpdatedDate: string | null;
  lastDeploymentStatusMessage: string | null;
  invokeUrl: string | null;
  defaultRouteSettings: HttpRouteSettings;
  /** Routes with their own settings, sorted by route key. */
  routeSettings: HttpRouteSettingsEntry[];
  /** Where and how the stage writes one log line per request; null when it writes none. */
  accessLog: { destinationArn: string; format: string } | null;
}

export type IntegrationInput =
  | { type: 'lambda'; functionArn: string; grantPermission: boolean }
  | { type: 'http'; method: string; url: string };

export interface CreateHttpApiInput {
  name: string;
  ipAddressType: IpAddressType;
  integrations: (IntegrationInput & { key: string })[];
  routes: { method: string; path: string; integrationKey: string | null }[];
  stages: { name: string; autoDeploy: boolean }[];
}

export interface CreateRouteInput {
  method: string;
  path: string;
  integrationId?: string;
}

/** Only what changes. */
export interface UpdateRouteInput {
  method?: string;
  path?: string;
  /** An integration to attach, or null to detach the current one. */
  integrationId?: string | null;
}

export interface CreateHttpStageInput {
  name: string;
  autoDeploy: boolean;
  description?: string;
}

export interface RestApiDetail {
  id: string;
  name: string;
  description: string | null;
  createdDate: string | null;
  endpointType: string | null;
  securityPolicy: string | null;
  apiStatus: string | null;
  rootResourceId: string | null;
  ipAddressType: string | null;
  apiKeySource: string | null;
  disableExecuteApiEndpoint: boolean;
  /** Smallest answer body in bytes that API Gateway compresses; null when compression is off. */
  minimumCompressionSize: number | null;
  binaryMediaTypes: string[];
}

export type RestIntegrationKind = 'lambda' | 'http' | 'vpc-link' | 'mock' | 'aws' | 'other';

export interface RestIntegrationSummary {
  type: string;
  kind: RestIntegrationKind;
  proxy: boolean;
  httpMethod: string | null;
  uri: string | null;
  functionArn: string | null;
  timeoutInMillis: number | null;
  passthroughBehavior: string | null;
  requestTemplates: Record<string, string>;
  /** integration.request.<location>.<name> to a method request value or a 'literal'. */
  requestParameters: Record<string, string>;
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

export type RequestValidatorKind = 'NONE' | 'BODY' | 'PARAMETERS' | 'BODY_AND_PARAMETERS';

export interface RestMethodResponse {
  statusCode: string;
  /** Response header name to whether it is required. */
  headers: Record<string, boolean>;
  /** Content type to model name. */
  models: Record<string, string>;
}

export interface RestIntegrationResponse {
  statusCode: string;
  /** null for the default response. */
  selectionPattern: string | null;
  contentHandling: string | null;
  /** Method response header name to its mapping value. */
  headerMappings: Record<string, string>;
  /** Content type to mapping template. */
  templates: Record<string, string>;
}

export interface RestMethodDetail extends RestMethodSummary {
  operationName: string | null;
  requestValidatorId: string | null;
  requestValidator: RequestValidatorKind;
  authorizerId: string | null;
  authorizationScopes: string[];
  /** method.request.<location>.<name> to whether it is required. */
  requestParameters: Record<string, boolean>;
  /** Content type to model name. */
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
  endpointType: RestEndpointType;
  ipAddressType: IpAddressType;
  securityPolicy?: string;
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
      subdomain: string;
      method: string;
      actionType: AwsActionType;
      actionValue: string;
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

export interface DeployRestApiInput {
  stageName: string;
  stageDescription?: string;
  description?: string;
}

export interface Deployment {
  deploymentId: string;
}

/** The two kinds of API that Playground tags; their tag routes differ only in the path. */
export type TaggableApiKind = 'http' | 'rest';

export interface SaveTagsInput {
  tags: Record<string, string>;
  /** The tags that the page was opened with. */
  loaded: Record<string, string>;
}
