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
  /** New limits, null to remove them, or left out to keep the current ones. */
  throttling?: ThrottlingLimits | null;
  detailedMetricsEnabled?: boolean;
}

export interface AccountSettings {
  throttling: { burstLimit: number | null; rateLimit: number | null };
}

export interface HttpRoute {
  id: string;
  routeKey: string;
  /** Null for the $default route. */
  method: string | null;
  path: string;
  integrationId: string | null;
  authorizationType: string;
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
}

export type RestIntegrationKind = 'lambda' | 'http' | 'mock' | 'aws' | 'other';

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
  endpointType: RestEndpointType;
  ipAddressType: IpAddressType;
  securityPolicy?: string;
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

export interface DeployRestApiInput {
  stageName: string;
  stageDescription?: string;
  description?: string;
}

export interface Deployment {
  deploymentId: string;
}

/** A Lambda function offered by the integration pickers. */
export interface LambdaFunctionOption {
  functionName: string;
  functionArn: string;
  runtime: string | null;
}
