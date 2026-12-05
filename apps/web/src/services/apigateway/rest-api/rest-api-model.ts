import { EMPTY_VALUE } from '../../../config';
import type {
  CreateRestApiInput,
  IpAddressType,
  MethodIntegrationInput,
  RestEndpointType,
  RestIntegrationSummary,
  RestResource,
} from '../apigateway-types';
import {
  isLambdaFunctionArn,
  toFunctionArn,
  validateFunction,
  validateHttpUrl,
  validatePathPart,
} from '../apigateway-format';

const MAX_API_NAME_LENGTH = 128;
const ROOT_PATH = '/';
const PATH_SEPARATOR = '/';
const HEADER_SEPARATOR = ':';
/** API Gateway's default integration timeout for REST APIs. */
export const DEFAULT_TIMEOUT_MS = 29000;
const MILLISECONDS_PER_SECOND = 1000;
const GREEDY_PARAMETER_PATTERN = /^\{[A-Za-z0-9._-]+\+\}$/;
const PATH_PARAMETER_PATTERN = /\{([A-Za-z0-9._-]+)(\+?)\}/g;
export const PROXY_RESOURCE_NAME = '{proxy+}';

/** Security policies the SDK knows, split the way the endpoint types accept them (convention). */
const REGIONAL_SECURITY_POLICIES = [
  'SecurityPolicy_TLS13_1_3_2025_09',
  'SecurityPolicy_TLS13_1_3_FIPS_2025_09',
  'SecurityPolicy_TLS13_1_2_PFS_PQ_2025_09',
  'SecurityPolicy_TLS13_1_2_FIPS_PFS_PQ_2025_09',
  'SecurityPolicy_TLS13_1_2_PQ_2025_09',
  'SecurityPolicy_TLS13_1_2_FIPS_PQ_2025_09',
  'SecurityPolicy_TLS13_1_2_Ext2_PQ_2025_09',
  'SecurityPolicy_TLS13_1_2_Ext2_FIPS_PQ_2025_09',
  'SecurityPolicy_TLS13_1_2_2021_06',
  'TLS_1_2',
  'TLS_1_0',
];
const EDGE_SECURITY_POLICIES = [
  'SecurityPolicy_TLS13_2025_EDGE',
  'SecurityPolicy_TLS12_PFS_2025_EDGE',
  'SecurityPolicy_TLS12_2018_EDGE',
  'TLS_1_2',
  'TLS_1_0',
];

export const ENDPOINT_TYPE_OPTIONS: { value: RestEndpointType; label: string }[] = [
  { value: 'REGIONAL', label: 'Regional' },
  { value: 'EDGE', label: 'Edge-optimized' },
  { value: 'PRIVATE', label: 'Private' },
];

export function securityPolicyOptions(endpointType: RestEndpointType): string[] {
  return endpointType === 'EDGE' ? EDGE_SECURITY_POLICIES : REGIONAL_SECURITY_POLICIES;
}

export interface CreateRestApiValues {
  name: string;
  description: string;
  endpointType: RestEndpointType;
  securityPolicy: string | null;
  ipAddressType: IpAddressType;
}

export type CreateRestApiErrors = Partial<Record<'name' | 'ipAddressType', string>>;

export function createDefaultRestApiValues(): CreateRestApiValues {
  return {
    name: '',
    description: '',
    endpointType: 'REGIONAL',
    securityPolicy: null,
    ipAddressType: 'ipv4',
  };
}

/** Private APIs only accept dualstack, and a policy must belong to the new endpoint type. */
export function changeEndpointType(
  values: CreateRestApiValues,
  endpointType: RestEndpointType,
): CreateRestApiValues {
  const keepsPolicy =
    values.securityPolicy !== null &&
    securityPolicyOptions(endpointType).includes(values.securityPolicy);
  return {
    ...values,
    endpointType,
    securityPolicy: keepsPolicy ? values.securityPolicy : null,
    ipAddressType: endpointType === 'PRIVATE' ? 'dualstack' : values.ipAddressType,
  };
}

export function validateCreateRestApi(values: CreateRestApiValues): CreateRestApiErrors {
  const errors: CreateRestApiErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Enter an API name.';
  else if (name.length > MAX_API_NAME_LENGTH) {
    errors.name = `The name can have up to ${MAX_API_NAME_LENGTH} characters.`;
  }
  if (values.endpointType === 'PRIVATE' && values.ipAddressType === 'ipv4') {
    errors.ipAddressType = 'Private APIs support only the Dualstack IP address type.';
  }
  return errors;
}

export function buildCreateRestApiInput(values: CreateRestApiValues): CreateRestApiInput {
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    ...(description ? { description } : {}),
    endpointType: values.endpointType,
    ipAddressType: values.ipAddressType,
    ...(values.securityPolicy ? { securityPolicy: values.securityPolicy } : {}),
  };
}

export interface ResourceTreeNode {
  resource: RestResource;
  depth: number;
  /** "/" for the root, "/<path part>" for the others, as the console's tree shows them. */
  label: string;
}

/** Flattens the resources depth first, children sorted by name, for an indented tree. */
export function buildResourceTree(resources: RestResource[]): ResourceTreeNode[] {
  const childrenByParent = new Map<string | null, RestResource[]>();
  for (const resource of resources) {
    const siblings = childrenByParent.get(resource.parentId) ?? [];
    siblings.push(resource);
    childrenByParent.set(resource.parentId, siblings);
  }
  const nodes: ResourceTreeNode[] = [];
  function visit(resource: RestResource, depth: number): void {
    const label = resource.path === ROOT_PATH ? ROOT_PATH : `/${resource.pathPart ?? ''}`;
    nodes.push({ resource, depth, label });
    const children = [...(childrenByParent.get(resource.id) ?? [])].sort((first, second) =>
      (first.pathPart ?? '').localeCompare(second.pathPart ?? ''),
    );
    for (const child of children) visit(child, depth + 1);
  }
  const knownIds = new Set(resources.map((resource) => resource.id));
  // Roots are resources whose parent is not in the list: normally only "/"
  const roots = resources
    .filter((resource) => resource.parentId === null || !knownIds.has(resource.parentId))
    .sort((first, second) => first.path.localeCompare(second.path));
  for (const root of roots) visit(root, 0);
  return nodes;
}

export function findRootResource(resources: RestResource[]): RestResource | undefined {
  return resources.find((resource) => resource.path === ROOT_PATH);
}

/** Joins a parent path and a new path part the way API Gateway builds resource paths. */
export function childPath(parentPath: string, pathPart: string): string {
  return parentPath === ROOT_PATH
    ? `${ROOT_PATH}${pathPart}`
    : `${parentPath}${PATH_SEPARATOR}${pathPart}`;
}

export function validateResourceName(name: string, isProxy: boolean): string | undefined {
  const pathPartError = validatePathPart(name);
  if (pathPartError) return pathPartError;
  if (isProxy && !GREEDY_PARAMETER_PATTERN.test(name.trim())) {
    return 'A proxy resource name is a greedy path parameter that ends with a plus sign, for example {proxy+}.';
  }
  return undefined;
}

export type IntegrationChoice = 'lambda' | 'http' | 'mock';

export interface CreateMethodValues {
  httpMethod: string | null;
  integrationType: IntegrationChoice;
  lambdaProxy: boolean;
  functionValue: string;
  httpProxy: boolean;
  httpEndpointMethod: string;
  endpointUrl: string;
}

export type CreateMethodErrors = Partial<
  Record<'httpMethod' | 'functionValue' | 'endpointUrl', string>
>;

export function createDefaultMethodValues(): CreateMethodValues {
  return {
    httpMethod: null,
    integrationType: 'lambda',
    lambdaProxy: true,
    functionValue: '',
    httpProxy: false,
    httpEndpointMethod: 'GET',
    endpointUrl: '',
  };
}

export function validateCreateMethod(values: CreateMethodValues): CreateMethodErrors {
  const errors: CreateMethodErrors = {};
  if (!values.httpMethod) errors.httpMethod = 'Choose a method type.';
  if (values.integrationType === 'lambda') {
    const functionError = validateFunction(values.functionValue);
    if (functionError) errors.functionValue = functionError;
  }
  if (values.integrationType === 'http') {
    const urlError = validateHttpUrl(values.endpointUrl);
    if (urlError) errors.endpointUrl = urlError;
  }
  return errors;
}

export function buildMethodIntegration(values: CreateMethodValues): MethodIntegrationInput {
  if (values.integrationType === 'lambda') {
    return {
      type: 'lambda',
      functionArn: toFunctionArn(values.functionValue),
      proxy: values.lambdaProxy,
      // The console adds the permission itself; without it the emulator answers 500
      grantPermission: true,
    };
  }
  if (values.integrationType === 'http') {
    return {
      type: 'http',
      method: values.httpEndpointMethod,
      url: values.endpointUrl.trim(),
      proxy: values.httpProxy,
    };
  }
  return { type: 'mock' };
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}

/** Console wording for the integration type column and summaries. */
export function formatRestIntegrationType(integration: RestIntegrationSummary | null): string {
  if (!integration) return EMPTY_VALUE;
  switch (integration.kind) {
    case 'lambda':
      return 'Lambda';
    case 'http':
      return 'HTTP';
    case 'mock':
      return 'Mock';
    case 'aws':
      return 'AWS service';
    default:
      return integration.type;
  }
}

/** "Lambda proxy", "HTTP" and so on, for the method execution summary. */
export function formatIntegrationSummary(integration: RestIntegrationSummary | null): string {
  if (!integration) return 'No integration';
  const type = formatRestIntegrationType(integration);
  return integration.proxy ? `${type} proxy` : type;
}

export function formatAuthorization(authorizationType: string): string {
  return authorizationType === 'NONE' ? 'None' : authorizationType;
}

export function formatApiKeyRequired(apiKeyRequired: boolean): string {
  return apiKeyRequired ? 'Required' : 'Not required';
}

export function formatBoolean(value: boolean): string {
  return value ? 'True' : 'False';
}

export function formatTimeout(timeoutInMillis: number | null): string {
  if (timeoutInMillis === null || timeoutInMillis === DEFAULT_TIMEOUT_MS) {
    return `Default (${DEFAULT_TIMEOUT_MS / MILLISECONDS_PER_SECOND} seconds)`;
  }
  return `${timeoutInMillis} ms`;
}

export function lambdaFunctionFromUri(integration: RestIntegrationSummary): string | null {
  return integration.functionArn && isLambdaFunctionArn(integration.functionArn)
    ? integration.functionArn
    : null;
}

export interface PathParameter {
  name: string;
  greedy: boolean;
}

/** The {name} and {name+} parameters of a resource path, in order. */
export function pathParameters(path: string): PathParameter[] {
  return [...path.matchAll(PATH_PARAMETER_PATTERN)].map((match) => ({
    name: match[1] ?? '',
    greedy: match[2] === '+',
  }));
}

/** Fills the path parameters and appends the query string, as the Test tab sends it. */
export function buildTestPath(
  path: string,
  parameterValues: Record<string, string>,
  queryString: string,
): string {
  const filledPath = path.replace(PATH_PARAMETER_PATTERN, (_match, name: string, plus: string) => {
    const value = parameterValues[name] ?? '';
    // A greedy parameter may span several segments, so its slashes stay as they are
    return plus === '+' ? value : encodeURIComponent(value);
  });
  const query = queryString.trim().replace(/^\?/, '');
  return query ? `${filledPath}?${query}` : filledPath;
}

export interface ParsedHeaders {
  headers: Record<string, string>;
  error?: string;
}

/** Parses "name:value" lines; blank lines are skipped. */
export function parseHeaderLines(text: string): ParsedHeaders {
  const headers: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const separatorIndex = line.indexOf(HEADER_SEPARATOR);
    const name = separatorIndex === -1 ? '' : line.slice(0, separatorIndex).trim();
    if (!name) {
      return { headers, error: 'Enter each header as name:value on its own line.' };
    }
    headers[name] = line.slice(separatorIndex + 1).trim();
  }
  return { headers };
}

/** Pretty-prints JSON bodies; any other text is shown unchanged. */
export function formatResponseBody(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
