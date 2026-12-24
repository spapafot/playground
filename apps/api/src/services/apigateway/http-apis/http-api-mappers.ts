import type {
  Api,
  Cors,
  Integration,
  Route,
  RouteSettings,
  Stage,
} from '@aws-sdk/client-apigatewayv2';
import {
  applyListEdit,
  assertLoadedState,
  changedSinceOpenedError,
} from '../../shared/loaded-state.js';
import { functionNameFromArn } from '../../shared/lambda-permission.js';

export const DEFAULT_STAGE_NAME = '$default';
export const DEFAULT_ROUTE_KEY = '$default';
const INTEGRATION_TARGET_PREFIX = 'integrations/';
export const LAMBDA_PAYLOAD_FORMAT_VERSION = '2.0';
export const HTTP_PAYLOAD_FORMAT_VERSION = '1.0';
export const LAMBDA_INTEGRATION_TYPE = 'AWS_PROXY';
export const HTTP_INTEGRATION_TYPE = 'HTTP_PROXY';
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
  /** The JWT or Lambda authorizer of the route. */
  authorizerId: string | null;
  /** Scopes a JWT must hold to call the route. */
  authorizationScopes: string[];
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
  /** Where and how the stage writes one log line per request; null when it writes none. */
  accessLog: { destinationArn: string; format: string } | null;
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

interface CorsLists {
  allowOrigins: string[];
  allowHeaders: string[];
  allowMethods: string[];
  exposeHeaders: string[];
}

/** Only the settings that change. */
export interface CorsInput extends Partial<CorsLists> {
  maxAge?: number;
  allowCredentials?: boolean;
  /** The lists that the page showed: what was added or removed elsewhere since then stays. */
  loaded?: Partial<CorsLists>;
}

export interface RouteSettingsInput {
  /** The limits to change, or null to turn throttling off. What is left out stays. */
  throttling?: { burstLimit?: number; rateLimit?: number } | null;
  detailedMetricsEnabled?: boolean;
  /** Whether throttling was on when the dialog was opened, to refuse a save from an older state. */
  loaded?: { throttling: boolean };
}

export interface ReimportResult {
  api: HttpApiDetail;
  /** What the emulator skipped, such as routes it could not integrate. */
  warnings: string[];
}

/** Only what changes. */
export interface UpdateRouteInput {
  method?: string;
  path?: string;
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

/** The stored CORS configuration with the changes, because UpdateApi replaces the whole of it. */
export function withCorsChanges(
  current: Cors = {},
  { loaded, maxAge, allowCredentials, ...lists }: CorsInput,
): Cors {
  const listOf = (key: keyof CorsLists, stored: string[] | undefined) =>
    lists[key] ? applyListEdit(stored ?? [], loaded?.[key] ?? stored ?? [], lists[key]) : stored;
  return {
    ...current,
    AllowOrigins: listOf('allowOrigins', current.AllowOrigins),
    AllowHeaders: listOf('allowHeaders', current.AllowHeaders),
    AllowMethods: listOf('allowMethods', current.AllowMethods),
    ExposeHeaders: listOf('exposeHeaders', current.ExposeHeaders),
    MaxAge: maxAge ?? current.MaxAge,
    AllowCredentials: allowCredentials ?? current.AllowCredentials,
  };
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

export function toTarget(integrationId: string): string {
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
    authorizerId: emptyToNull(route.AuthorizerId),
    authorizationScopes: route.AuthorizationScopes ?? [],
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
    accessLog: stage.AccessLogSettings?.DestinationArn
      ? {
          destinationArn: stage.AccessLogSettings.DestinationArn,
          format: stage.AccessLogSettings.Format ?? '',
        }
      : null,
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
 * One limit alone changes a pair that is on. When throttling was turned off elsewhere, the other
 * limit is gone, and the save would leave a pair that nobody chose. `loaded` also refuses to turn
 * it on over limits that were set elsewhere.
 */
function assertThrottlingPair(
  subject: string,
  current: RouteSettings | undefined,
  { throttling, loaded }: RouteSettingsInput,
): void {
  if (!throttling) return;
  const isOn =
    current?.ThrottlingBurstLimit !== undefined || current?.ThrottlingRateLimit !== undefined;
  assertLoadedState(subject, loaded?.throttling, isOn);
  const isPair = throttling.burstLimit !== undefined && throttling.rateLimit !== undefined;
  if (!isOn && !isPair) throw changedSinceOpenedError(subject);
}

/**
 * UpdateStage replaces DefaultRouteSettings, and each route's entry in RouteSettings, as a
 * whole. So a change of one limit keeps the other one, the metrics flag and the settings
 * Playground does not show (DataTraceEnabled, LoggingLevel). `subject` names the throttling in
 * the error for throttling that was turned on or off since the page was opened.
 */
export function mergeRouteSettings(
  subject: string,
  current: RouteSettings | undefined,
  input: RouteSettingsInput,
): RouteSettings {
  assertThrottlingPair(subject, current, input);
  const merged: RouteSettings = { ...current };
  if (input.throttling === null) {
    delete merged.ThrottlingBurstLimit;
    delete merged.ThrottlingRateLimit;
  } else if (input.throttling) {
    const { burstLimit, rateLimit } = input.throttling;
    if (burstLimit !== undefined) merged.ThrottlingBurstLimit = burstLimit;
    if (rateLimit !== undefined) merged.ThrottlingRateLimit = rateLimit;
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
