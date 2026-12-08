import {
  type Api,
  type ApiGatewayV2Client,
  type Cors,
  CreateApiCommand,
  CreateDeploymentCommand,
  CreateIntegrationCommand,
  CreateRouteCommand,
  CreateStageCommand,
  DeleteApiCommand,
  DeleteCorsConfigurationCommand,
  DeleteIntegrationCommand,
  DeleteRouteCommand,
  DeleteRouteSettingsCommand,
  DeleteStageCommand,
  GetApiCommand,
  GetApisCommand,
  GetIntegrationsCommand,
  GetRouteCommand,
  GetRoutesCommand,
  GetStageCommand,
  GetStagesCommand,
  GetTagsCommand,
  type Integration,
  ReimportApiCommand,
  type Route,
  type RouteSettings,
  type Stage,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateApiCommand,
  UpdateRouteCommand,
  UpdateStageCommand,
} from '@aws-sdk/client-apigatewayv2';
import type { LambdaClient } from '@aws-sdk/client-lambda';
import { functionNameFromArn } from '../shared/lambda-permission.js';
import { diffTags } from '../shared/tags.js';
import { grantApiInvokePermission } from './lambda-permission.js';

export const DEFAULT_STAGE_NAME = '$default';
export const DEFAULT_ROUTE_KEY = '$default';
const INTEGRATION_TARGET_PREFIX = 'integrations/';
const LAMBDA_PAYLOAD_FORMAT_VERSION = '2.0';
const HTTP_PAYLOAD_FORMAT_VERSION = '1.0';
const LAMBDA_INTEGRATION_TYPE = 'AWS_PROXY';
const HTTP_INTEGRATION_TYPE = 'HTTP_PROXY';
const ROUTE_KEY_SEPARATOR = ' ';

export type HttpApiProtocol = 'HTTP' | 'WEBSOCKET';
export type IntegrationKind = 'lambda' | 'http' | 'other';

export interface HttpApiSummary {
  id: string;
  name: string;
  description: string | null;
  protocol: HttpApiProtocol;
  createdDate: string | null;
  apiEndpoint: string | null;
}

export interface HttpCors {
  allowOrigins: string[];
  allowHeaders: string[];
  allowMethods: string[];
  exposeHeaders: string[];
  /** Seconds a browser may cache a preflight answer; null when not set. */
  maxAge: number | null;
  allowCredentials: boolean;
}

export interface HttpApiDetail extends HttpApiSummary {
  ipAddressType: string | null;
  disableExecuteApiEndpoint: boolean;
  /** Null when the API has no CORS configuration. */
  cors: HttpCors | null;
}

export interface HttpRouteSettings {
  throttlingBurstLimit: number | null;
  throttlingRateLimit: number | null;
  detailedMetricsEnabled: boolean;
}

export interface HttpRouteSettingsEntry extends HttpRouteSettings {
  routeKey: string;
}

export interface HttpRoute {
  id: string;
  routeKey: string;
  /** Null for the $default route, which matches every method. */
  method: string | null;
  /** "$default" for the catch-all route. */
  path: string;
  integrationId: string | null;
  authorizationType: string;
}

export interface HttpIntegration {
  id: string;
  kind: IntegrationKind;
  integrationType: string;
  /** Lambda function ARN or HTTP URL. */
  uri: string | null;
  /** Function name for Lambda integrations, null otherwise. */
  functionName: string | null;
  /** HTTP method API Gateway uses to call an HTTP URL; "POST" for Lambda. */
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
  /** The URL that reaches this stage through the emulator. */
  invokeUrl: string | null;
  defaultRouteSettings: HttpRouteSettings;
  /** Routes with their own settings, sorted by route key. */
  routeSettings: HttpRouteSettingsEntry[];
}

export type IntegrationInput =
  | { type: 'lambda'; functionArn: string; grantPermission: boolean }
  | { type: 'http'; method: string; url: string };

export interface RouteInput {
  /** Ignored for the $default route. */
  method: string;
  path: string;
}

export interface CreateHttpApiInput {
  name: string;
  ipAddressType: 'ipv4' | 'dualstack';
  integrations: (IntegrationInput & { key: string })[];
  routes: (RouteInput & { integrationKey: string | null })[];
  stages: { name: string; autoDeploy: boolean }[];
}

export interface CreateStageInput {
  name: string;
  autoDeploy: boolean;
  description?: string;
}

export interface CorsInput {
  allowOrigins: string[];
  allowHeaders: string[];
  allowMethods: string[];
  exposeHeaders: string[];
  maxAge: number;
  allowCredentials: boolean;
}

export interface RouteSettingsInput {
  /** New limits, null to remove them, or left out to keep the current ones. */
  throttling?: { burstLimit: number; rateLimit: number } | null;
  detailedMetricsEnabled?: boolean;
}

export interface ReimportResult {
  api: HttpApiDetail;
  /** What the emulator skipped, such as routes it could not integrate. */
  warnings: string[];
}

export interface UpdateRouteInput {
  route?: RouteInput;
  /** An integration ID to attach, or null to detach the current one. */
  integrationId?: string | null;
}

function toIsoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function emptyToNull(value: string | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

export function toRouteKey({ method, path }: RouteInput): string {
  return path === DEFAULT_ROUTE_KEY ? DEFAULT_ROUTE_KEY : `${method}${ROUTE_KEY_SEPARATOR}${path}`;
}

export function splitRouteKey(routeKey: string): { method: string | null; path: string } {
  const separatorIndex = routeKey.indexOf(ROUTE_KEY_SEPARATOR);
  if (separatorIndex === -1) return { method: null, path: routeKey };
  return { method: routeKey.slice(0, separatorIndex), path: routeKey.slice(separatorIndex + 1) };
}

export function integrationIdFromTarget(target: string | undefined): string | null {
  if (!target?.startsWith(INTEGRATION_TARGET_PREFIX)) return null;
  return target.slice(INTEGRATION_TARGET_PREFIX.length);
}

function toTarget(integrationId: string): string {
  return `${INTEGRATION_TARGET_PREFIX}${integrationId}`;
}

/**
 * Where the emulator serves an HTTP API. The emulator's own ApiEndpoint has changed form between
 * releases (an unresolvable amazonaws.com host, then a port from its listener range, which only a
 * container that publishes that range can reach), so the URL is built from the emulator endpoint,
 * which serves /_aws/execute-api on every release.
 */
export function httpApiEndpoint(executeApiBaseUrl: string, apiId: string): string {
  return `${executeApiBaseUrl}/${apiId}`;
}

/** The $default stage answers at the API endpoint itself; other stages under their name. */
export function stageInvokeUrl(apiEndpoint: string | null, stageName: string): string | null {
  if (!apiEndpoint) return null;
  return stageName === DEFAULT_STAGE_NAME ? apiEndpoint : `${apiEndpoint}/${stageName}`;
}

/** WebSocket APIs keep the emulator's own wss:// endpoint. */
export function toHttpApiSummary(api: Partial<Api>, executeApiBaseUrl: string): HttpApiSummary {
  const id = api.ApiId ?? '';
  const isWebSocket = api.ProtocolType === 'WEBSOCKET';
  return {
    id,
    name: api.Name ?? '',
    description: emptyToNull(api.Description),
    protocol: isWebSocket ? 'WEBSOCKET' : 'HTTP',
    createdDate: toIsoDate(api.CreatedDate),
    apiEndpoint: isWebSocket
      ? emptyToNull(api.ApiEndpoint)
      : httpApiEndpoint(executeApiBaseUrl, id),
  };
}

export function toHttpCors(cors: Cors | undefined): HttpCors | null {
  if (!cors) return null;
  return {
    allowOrigins: cors.AllowOrigins ?? [],
    allowHeaders: cors.AllowHeaders ?? [],
    allowMethods: cors.AllowMethods ?? [],
    exposeHeaders: cors.ExposeHeaders ?? [],
    maxAge: cors.MaxAge ?? null,
    allowCredentials: cors.AllowCredentials ?? false,
  };
}

export function toHttpApiDetail(api: Partial<Api>, executeApiBaseUrl: string): HttpApiDetail {
  return {
    ...toHttpApiSummary(api, executeApiBaseUrl),
    ipAddressType: emptyToNull(api.IpAddressType),
    disableExecuteApiEndpoint: api.DisableExecuteApiEndpoint ?? false,
    cors: toHttpCors(api.CorsConfiguration),
  };
}

export function toHttpRoute(route: Partial<Route>): HttpRoute {
  const routeKey = route.RouteKey ?? '';
  return {
    id: route.RouteId ?? '',
    routeKey,
    ...splitRouteKey(routeKey),
    integrationId: integrationIdFromTarget(route.Target),
    authorizationType: route.AuthorizationType ?? 'NONE',
  };
}

function integrationKind(
  integrationType: string | undefined,
  uri: string | undefined,
): IntegrationKind {
  if (integrationType === LAMBDA_INTEGRATION_TYPE && uri?.startsWith('arn:')) return 'lambda';
  if (integrationType === HTTP_INTEGRATION_TYPE) return 'http';
  return 'other';
}

export function toHttpIntegration(integration: Partial<Integration>): HttpIntegration {
  const kind = integrationKind(integration.IntegrationType, integration.IntegrationUri);
  const uri = emptyToNull(integration.IntegrationUri);
  return {
    id: integration.IntegrationId ?? '',
    kind,
    integrationType: integration.IntegrationType ?? '',
    uri,
    functionName: kind === 'lambda' && uri ? functionNameFromArn(uri) : null,
    method: emptyToNull(integration.IntegrationMethod),
    payloadFormatVersion: emptyToNull(integration.PayloadFormatVersion),
    timeoutInMillis: integration.TimeoutInMillis ?? null,
    description: emptyToNull(integration.Description),
  };
}

export function toHttpStage(stage: Partial<Stage>, apiEndpoint: string | null): HttpStage {
  const name = stage.StageName ?? '';
  return {
    name,
    autoDeploy: stage.AutoDeploy ?? false,
    deploymentId: emptyToNull(stage.DeploymentId),
    description: emptyToNull(stage.Description),
    createdDate: toIsoDate(stage.CreatedDate),
    lastUpdatedDate: toIsoDate(stage.LastUpdatedDate),
    lastDeploymentStatusMessage: emptyToNull(stage.LastDeploymentStatusMessage),
    invokeUrl: stageInvokeUrl(apiEndpoint, name),
    defaultRouteSettings: toHttpRouteSettings(stage.DefaultRouteSettings),
    routeSettings: Object.entries(stage.RouteSettings ?? {})
      .map(([routeKey, settings]) => ({ routeKey, ...toHttpRouteSettings(settings) }))
      .sort((first, second) => first.routeKey.localeCompare(second.routeKey)),
  };
}

export function toHttpRouteSettings(settings: RouteSettings | undefined): HttpRouteSettings {
  return {
    throttlingBurstLimit: settings?.ThrottlingBurstLimit ?? null,
    throttlingRateLimit: settings?.ThrottlingRateLimit ?? null,
    detailedMetricsEnabled: settings?.DetailedMetricsEnabled ?? false,
  };
}

/**
 * UpdateStage replaces DefaultRouteSettings, and each route's entry in RouteSettings, as a
 * whole. So a throttling change keeps the metrics flag and the settings Playground does not
 * show (DataTraceEnabled, LoggingLevel), and the other way round.
 */
export function mergeRouteSettings(
  current: RouteSettings | undefined,
  input: RouteSettingsInput,
): RouteSettings {
  const merged: RouteSettings = { ...current };
  if (input.throttling === null) {
    delete merged.ThrottlingBurstLimit;
    delete merged.ThrottlingRateLimit;
  } else if (input.throttling) {
    merged.ThrottlingBurstLimit = input.throttling.burstLimit;
    merged.ThrottlingRateLimit = input.throttling.rateLimit;
  }
  if (input.detailedMetricsEnabled !== undefined) {
    merged.DetailedMetricsEnabled = input.detailedMetricsEnabled;
  }
  return merged;
}

/** The ARN tagging calls take for an HTTP API; API Gateway ARNs have no account ID. */
export function httpApiArn(region: string, apiId: string): string {
  return `arn:aws:apigateway:${region}::/apis/${apiId}`;
}

export function createHttpApiService(
  getClient: () => ApiGatewayV2Client,
  getLambdaClient: () => LambdaClient,
  executeApiBaseUrl: string,
  region: string,
) {
  const endpointOf = (apiId: string) => httpApiEndpoint(executeApiBaseUrl, apiId);

  /** GetApis has no paginator in the SDK, so the pages are followed by hand. */
  async function listAllApis(): Promise<Api[]> {
    const apis: Api[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(new GetApisCommand({ NextToken: nextToken }));
      apis.push(...(page.Items ?? []));
      nextToken = page.NextToken;
    } while (nextToken);
    return apis;
  }

  async function listHttpApis(): Promise<HttpApiSummary[]> {
    return (await listAllApis()).map((api) => toHttpApiSummary(api, executeApiBaseUrl));
  }

  async function getHttpApi(apiId: string): Promise<HttpApiDetail> {
    const api = await getClient().send(new GetApiCommand({ ApiId: apiId }));
    return toHttpApiDetail(api, executeApiBaseUrl);
  }

  async function deleteHttpApi(apiId: string): Promise<void> {
    await getClient().send(new DeleteApiCommand({ ApiId: apiId }));
  }

  async function getTags(apiId: string): Promise<Record<string, string>> {
    const response = await getClient().send(
      new GetTagsCommand({ ResourceArn: httpApiArn(region, apiId) }),
    );
    return response.Tags ?? {};
  }

  /** Replaces the API's tags with the given set, as the console's Manage tags dialog saves. */
  async function setTags(apiId: string, tags: Record<string, string>): Promise<void> {
    const resourceArn = httpApiArn(region, apiId);
    const { removedKeys, changedTags } = diffTags(await getTags(apiId), tags);
    if (removedKeys.length > 0) {
      await getClient().send(
        new UntagResourceCommand({ ResourceArn: resourceArn, TagKeys: removedKeys }),
      );
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagResourceCommand({ ResourceArn: resourceArn, Tags: changedTags }),
      );
    }
  }

  /** UpdateApi replaces the whole CORS configuration, so every field is sent. */
  async function updateCors(apiId: string, cors: CorsInput): Promise<HttpApiDetail> {
    const updated = await getClient().send(
      new UpdateApiCommand({
        ApiId: apiId,
        CorsConfiguration: {
          AllowOrigins: cors.allowOrigins,
          AllowHeaders: cors.allowHeaders,
          AllowMethods: cors.allowMethods,
          ExposeHeaders: cors.exposeHeaders,
          MaxAge: cors.maxAge,
          AllowCredentials: cors.allowCredentials,
        },
      }),
    );
    return toHttpApiDetail(updated, executeApiBaseUrl);
  }

  async function deleteCors(apiId: string): Promise<void> {
    await getClient().send(new DeleteCorsConfigurationCommand({ ApiId: apiId }));
  }

  /** Replaces the routes and integrations; the API keeps its ID and stages. */
  async function reimportApi(
    apiId: string,
    body: string,
    failOnWarnings: boolean,
  ): Promise<ReimportResult> {
    const reimported = await getClient().send(
      new ReimportApiCommand({ ApiId: apiId, Body: body, FailOnWarnings: failOnWarnings }),
    );
    return {
      api: toHttpApiDetail(reimported, executeApiBaseUrl),
      warnings: reimported.Warnings ?? [],
    };
  }

  async function createIntegration(
    apiId: string,
    input: IntegrationInput,
  ): Promise<HttpIntegration> {
    if (input.type === 'lambda') {
      const created = await getClient().send(
        new CreateIntegrationCommand({
          ApiId: apiId,
          IntegrationType: LAMBDA_INTEGRATION_TYPE,
          IntegrationUri: input.functionArn,
          PayloadFormatVersion: LAMBDA_PAYLOAD_FORMAT_VERSION,
        }),
      );
      if (input.grantPermission) {
        await grantApiInvokePermission(getLambdaClient(), input.functionArn, apiId);
      }
      return toHttpIntegration(created);
    }
    const created = await getClient().send(
      new CreateIntegrationCommand({
        ApiId: apiId,
        IntegrationType: HTTP_INTEGRATION_TYPE,
        IntegrationMethod: input.method,
        IntegrationUri: input.url,
        PayloadFormatVersion: HTTP_PAYLOAD_FORMAT_VERSION,
      }),
    );
    return toHttpIntegration(created);
  }

  async function createRoute(
    apiId: string,
    route: RouteInput,
    integrationId: string | null,
  ): Promise<HttpRoute> {
    const created = await getClient().send(
      new CreateRouteCommand({
        ApiId: apiId,
        RouteKey: toRouteKey(route),
        Target: integrationId ? toTarget(integrationId) : undefined,
      }),
    );
    return toHttpRoute(created);
  }

  async function createStage(apiId: string, input: CreateStageInput): Promise<HttpStage> {
    const created = await getClient().send(
      new CreateStageCommand({
        ApiId: apiId,
        StageName: input.name,
        AutoDeploy: input.autoDeploy,
        Description: input.description || undefined,
      }),
    );
    return toHttpStage(created, endpointOf(apiId));
  }

  /**
   * The wizard's create: the API, then its integrations, routes and stages, in the order
   * the console uses. A half-built API is deleted again so a failed create leaves nothing.
   */
  async function createHttpApi(input: CreateHttpApiInput): Promise<HttpApiDetail> {
    const api = await getClient().send(
      new CreateApiCommand({
        Name: input.name,
        ProtocolType: 'HTTP',
        IpAddressType: input.ipAddressType,
      }),
    );
    const apiId = api.ApiId ?? '';
    try {
      const integrationIds = new Map<string, string>();
      for (const integration of input.integrations) {
        const created = await createIntegration(apiId, integration);
        integrationIds.set(integration.key, created.id);
      }
      for (const route of input.routes) {
        const integrationId = route.integrationKey
          ? (integrationIds.get(route.integrationKey) ?? null)
          : null;
        await createRoute(apiId, route, integrationId);
      }
      for (const stage of input.stages) {
        await getClient().send(
          new CreateStageCommand({
            ApiId: apiId,
            StageName: stage.name,
            AutoDeploy: stage.autoDeploy,
          }),
        );
      }
    } catch (error) {
      await getClient().send(new DeleteApiCommand({ ApiId: apiId }));
      throw error;
    }
    return toHttpApiDetail(api, executeApiBaseUrl);
  }

  async function listRoutes(apiId: string): Promise<HttpRoute[]> {
    const routes: HttpRoute[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new GetRoutesCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      routes.push(...(page.Items ?? []).map(toHttpRoute));
      nextToken = page.NextToken;
    } while (nextToken);
    return routes;
  }

  /**
   * The emulator refuses an empty Target, so a route loses its integration by being created
   * again under the same key. The route gets a new ID.
   */
  async function recreateRouteWithoutTarget(
    apiId: string,
    route: Partial<Route>,
  ): Promise<HttpRoute> {
    await getClient().send(new DeleteRouteCommand({ ApiId: apiId, RouteId: route.RouteId }));
    const created = await getClient().send(
      new CreateRouteCommand({
        ApiId: apiId,
        RouteKey: route.RouteKey,
        AuthorizationType: route.AuthorizationType,
      }),
    );
    return toHttpRoute(created);
  }

  async function updateRoute(
    apiId: string,
    routeId: string,
    input: UpdateRouteInput,
  ): Promise<HttpRoute> {
    const current = await getClient().send(new GetRouteCommand({ ApiId: apiId, RouteId: routeId }));
    const routeKey = input.route ? toRouteKey(input.route) : current.RouteKey;
    const detaches = input.integrationId === null && current.Target !== undefined;
    if (detaches) {
      return recreateRouteWithoutTarget(apiId, { ...current, RouteKey: routeKey });
    }
    const updated = await getClient().send(
      new UpdateRouteCommand({
        ApiId: apiId,
        RouteId: routeId,
        RouteKey: routeKey,
        Target: input.integrationId ? toTarget(input.integrationId) : undefined,
      }),
    );
    return toHttpRoute(updated);
  }

  async function deleteRoute(apiId: string, routeId: string): Promise<void> {
    await getClient().send(new DeleteRouteCommand({ ApiId: apiId, RouteId: routeId }));
  }

  async function listIntegrations(apiId: string): Promise<HttpIntegration[]> {
    const integrations: HttpIntegration[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new GetIntegrationsCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      integrations.push(...(page.Items ?? []).map(toHttpIntegration));
      nextToken = page.NextToken;
    } while (nextToken);
    return integrations;
  }

  async function deleteIntegration(apiId: string, integrationId: string): Promise<void> {
    await getClient().send(
      new DeleteIntegrationCommand({ ApiId: apiId, IntegrationId: integrationId }),
    );
  }

  async function listStages(apiId: string): Promise<HttpStage[]> {
    const stages: HttpStage[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new GetStagesCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      stages.push(...(page.Items ?? []).map((stage) => toHttpStage(stage, endpointOf(apiId))));
      nextToken = page.NextToken;
    } while (nextToken);
    return stages;
  }

  async function getStage(apiId: string, stageName: string): Promise<HttpStage> {
    const stage = await getClient().send(
      new GetStageCommand({ ApiId: apiId, StageName: stageName }),
    );
    return toHttpStage(stage, endpointOf(apiId));
  }

  /** UpdateStage keeps the fields it is not sent, so the route settings survive this. */
  async function updateStage(apiId: string, stageName: string, autoDeploy: boolean): Promise<void> {
    await getClient().send(
      new UpdateStageCommand({ ApiId: apiId, StageName: stageName, AutoDeploy: autoDeploy }),
    );
  }

  async function updateDefaultRouteSettings(
    apiId: string,
    stageName: string,
    input: RouteSettingsInput,
  ): Promise<HttpStage> {
    const current = await getClient().send(
      new GetStageCommand({ ApiId: apiId, StageName: stageName }),
    );
    const updated = await getClient().send(
      new UpdateStageCommand({
        ApiId: apiId,
        StageName: stageName,
        DefaultRouteSettings: mergeRouteSettings(current.DefaultRouteSettings, input),
      }),
    );
    return toHttpStage(updated, endpointOf(apiId));
  }

  /** The whole RouteSettings map is sent, because UpdateStage replaces it. */
  async function updateRouteSettings(
    apiId: string,
    stageName: string,
    routeKey: string,
    input: RouteSettingsInput,
  ): Promise<HttpStage> {
    const current = await getClient().send(
      new GetStageCommand({ ApiId: apiId, StageName: stageName }),
    );
    const routeSettings = current.RouteSettings ?? {};
    const updated = await getClient().send(
      new UpdateStageCommand({
        ApiId: apiId,
        StageName: stageName,
        RouteSettings: {
          ...routeSettings,
          [routeKey]: mergeRouteSettings(routeSettings[routeKey], input),
        },
      }),
    );
    return toHttpStage(updated, endpointOf(apiId));
  }

  async function deleteRouteSettings(
    apiId: string,
    stageName: string,
    routeKey: string,
  ): Promise<void> {
    await getClient().send(
      new DeleteRouteSettingsCommand({ ApiId: apiId, StageName: stageName, RouteKey: routeKey }),
    );
  }

  async function deleteStage(apiId: string, stageName: string): Promise<void> {
    await getClient().send(new DeleteStageCommand({ ApiId: apiId, StageName: stageName }));
  }

  async function deployStage(
    apiId: string,
    stageName: string,
    description?: string,
  ): Promise<{ deploymentId: string }> {
    const deployment = await getClient().send(
      new CreateDeploymentCommand({
        ApiId: apiId,
        StageName: stageName,
        Description: description || undefined,
      }),
    );
    return { deploymentId: deployment.DeploymentId ?? '' };
  }

  return {
    listHttpApis,
    getHttpApi,
    createHttpApi,
    deleteHttpApi,
    getTags,
    setTags,
    updateCors,
    deleteCors,
    reimportApi,
    listRoutes,
    createRoute,
    updateRoute,
    deleteRoute,
    listIntegrations,
    createIntegration,
    deleteIntegration,
    listStages,
    getStage,
    createStage,
    updateStage,
    updateDefaultRouteSettings,
    updateRouteSettings,
    deleteRouteSettings,
    deleteStage,
    deployStage,
  };
}

export type HttpApiService = ReturnType<typeof createHttpApiService>;
