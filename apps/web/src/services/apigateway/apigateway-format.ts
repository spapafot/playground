import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION, EMPTY_VALUE } from '../../config';
import type { ApiProtocol, HttpIntegration } from './apigateway-types';

export const ROUTE_METHODS = ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'HEAD', 'OPTIONS', 'DELETE'];
export const REST_METHODS = ['ANY', 'DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'];
export const DEFAULT_STAGE_NAME = '$default';
export const DEFAULT_ROUTE_PATH = '$default';

const ARN_SEPARATOR = ':';
const FUNCTION_NAME_ARN_INDEX = 6;
const LAMBDA_ARN_PATTERN =
  /^arn:aws[a-z-]*:lambda:[a-z0-9-]+:\d{12}:function:[A-Za-z0-9_-]+(:[A-Za-z0-9$_-]+)?$/;
const FUNCTION_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const ROUTE_PATH_PATTERN = /^(\$default|\/|(\/[^\s/]+)+)$/;
const HTTP_STAGE_NAME_PATTERN = /^(\$default|[A-Za-z0-9_-]+)$/;
const REST_STAGE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const PATH_PART_PATTERN = /^(\{[A-Za-z0-9._-]+\+?\}|[A-Za-z0-9._~:@!$&'()*,;=-]+)$/;
const HTTP_URL_PATTERN = /^https?:\/\/[^\s/]+/;

const PROTOCOL_LABELS: Record<ApiProtocol, string> = {
  HTTP: 'HTTP',
  REST: 'REST',
  WEBSOCKET: 'WebSocket',
};

const ENDPOINT_TYPE_LABELS: Record<string, string> = {
  REGIONAL: 'Regional',
  EDGE: 'Edge-optimized',
  PRIVATE: 'Private',
};

const IP_ADDRESS_TYPE_LABELS: Record<string, string> = {
  ipv4: 'IPv4',
  dualstack: 'Dualstack',
};

export function formatProtocol(protocol: ApiProtocol): string {
  return PROTOCOL_LABELS[protocol];
}

export function formatEndpointType(endpointType: string | null): string {
  if (!endpointType) return EMPTY_VALUE;
  return ENDPOINT_TYPE_LABELS[endpointType] ?? endpointType;
}

export function formatIpAddressType(ipAddressType: string | null): string {
  if (!ipAddressType) return EMPTY_VALUE;
  return IP_ADDRESS_TYPE_LABELS[ipAddressType] ?? ipAddressType;
}

const API_KEY_SOURCE_LABELS: Record<string, string> = {
  HEADER: 'Header',
  AUTHORIZER: 'Authorizer',
};

/** "HEADER" as "Header", as the Edit API settings page names the choices. */
export function formatApiKeySource(apiKeySource: string | null): string {
  if (!apiKeySource) return EMPTY_VALUE;
  return API_KEY_SOURCE_LABELS[apiKeySource] ?? apiKeySource;
}

/** "AVAILABLE" as "Available". */
export function formatApiStatus(apiStatus: string | null): string {
  if (!apiStatus) return EMPTY_VALUE;
  return apiStatus.charAt(0) + apiStatus.slice(1).toLowerCase();
}

export function isLambdaFunctionArn(value: string): boolean {
  return LAMBDA_ARN_PATTERN.test(value);
}

export function functionNameFromArn(functionArn: string): string {
  return functionArn.split(ARN_SEPARATOR)[FUNCTION_NAME_ARN_INDEX] ?? functionArn;
}

/**
 * Accepts a function ARN or a bare function name, which becomes the ARN of that function in
 * the emulator's account and region. Anything else is returned unchanged for validation.
 */
export function toFunctionArn(value: string): string {
  const trimmed = value.trim();
  if (FUNCTION_NAME_PATTERN.test(trimmed)) {
    return `arn:aws:lambda:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:function:${trimmed}`;
  }
  return trimmed;
}

export function validateFunction(value: string): string | undefined {
  if (!value.trim()) return 'Choose a Lambda function or enter its ARN.';
  if (!isLambdaFunctionArn(toFunctionArn(value))) {
    return 'Enter a function name or a Lambda function ARN (arn:aws:lambda:...:function:...).';
  }
  return undefined;
}

export function validateRoutePath(path: string): string | undefined {
  if (!path.trim()) return 'Enter a resource path.';
  if (!ROUTE_PATH_PATTERN.test(path.trim())) {
    return 'The path must start with "/", have no blanks or empty segments, or be $default.';
  }
  return undefined;
}

export function validateHttpStageName(name: string): string | undefined {
  if (!name.trim()) return 'Enter a stage name.';
  if (!HTTP_STAGE_NAME_PATTERN.test(name.trim())) {
    return 'Stage names can contain only alphanumeric characters, hyphens and underscores, or be $default.';
  }
  return undefined;
}

export function validateRestStageName(name: string): string | undefined {
  if (!name.trim()) return 'Enter a stage name.';
  if (!REST_STAGE_NAME_PATTERN.test(name.trim())) {
    return 'Stage names can contain only alphanumeric characters, hyphens and underscores.';
  }
  return undefined;
}

export function validatePathPart(pathPart: string): string | undefined {
  if (!pathPart.trim()) return 'Enter a resource name.';
  if (!PATH_PART_PATTERN.test(pathPart.trim())) {
    return 'Use letters, numbers and the characters -._~ or a path parameter such as {id} or {proxy+}.';
  }
  return undefined;
}

export function validateHttpUrl(url: string): string | undefined {
  if (!url.trim()) return 'Enter a URL.';
  if (!HTTP_URL_PATTERN.test(url.trim()))
    return 'Enter a URL that starts with http:// or https://.';
  return undefined;
}

/** "my-function (Lambda)" or "https://example.com (HTTP)", as the console labels targets. */
export function formatIntegrationTarget(integration: HttpIntegration): string {
  if (integration.kind === 'lambda')
    return `${integration.functionName ?? integration.uri} (Lambda)`;
  if (integration.kind === 'http') return `${integration.uri ?? EMPTY_VALUE} (HTTP)`;
  return `${integration.uri ?? integration.id} (${integration.integrationType})`;
}

export function formatIntegrationType(integration: HttpIntegration): string {
  if (integration.kind === 'lambda') return 'Lambda function';
  if (integration.kind === 'http') return 'HTTP URI';
  return integration.integrationType;
}

export function formatRouteKey(method: string | null, path: string): string {
  return method ? `${method} ${path}` : path;
}
