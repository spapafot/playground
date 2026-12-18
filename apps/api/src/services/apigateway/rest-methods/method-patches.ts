import type { PatchOperation } from '@aws-sdk/client-api-gateway';

const RESPONSE_HEADER_PREFIX = 'method.response.header.';
const COGNITO_AUTHORIZATION = 'COGNITO_USER_POOLS';
const AUTHORIZER_TYPES = new Set(['CUSTOM', COGNITO_AUTHORIZATION]);

export interface MethodRequestInput {
  authorizationType: 'NONE' | 'AWS_IAM' | 'CUSTOM' | 'COGNITO_USER_POOLS';
  authorizerId: string | null;
  authorizationScopes: string[];
  apiKeyRequired: boolean;
  requestValidatorId: string | null;
  operationName: string;
  requestParameters: Record<string, boolean>;
  requestModels: Record<string, string>;
}

export interface CurrentMethodRequest {
  authorizationType?: string;
  authorizerId?: string;
  authorizationScopes?: string[];
  apiKeyRequired?: boolean;
  requestValidatorId?: string;
  operationName?: string;
  requestParameters?: Record<string, boolean>;
  requestModels?: Record<string, string>;
}

/** JSON Pointer escaping for a map key in a patch path: "/" becomes "~1", "~" becomes "~0". */
export function escapePatchKey(key: string): string {
  return key.replace(/~/g, '~0').replace(/\//g, '~1');
}

/** add, replace and remove operations that turn one string map into another. */
export function diffMapPatches(
  basePath: string,
  current: Record<string, string>,
  wanted: Record<string, string>,
): PatchOperation[] {
  const operations: PatchOperation[] = [];
  for (const key of Object.keys(current)) {
    if (!(key in wanted)) {
      operations.push({ op: 'remove', path: `${basePath}/${escapePatchKey(key)}` });
    }
  }
  for (const [key, value] of Object.entries(wanted)) {
    if (!(key in current)) {
      operations.push({ op: 'add', path: `${basePath}/${escapePatchKey(key)}`, value });
    } else if (current[key] !== value) {
      operations.push({ op: 'replace', path: `${basePath}/${escapePatchKey(key)}`, value });
    }
  }
  return operations;
}

function booleanMapAsStrings(map: Record<string, boolean>): Record<string, string> {
  return Object.fromEntries(Object.entries(map).map(([key, value]) => [key, String(value)]));
}

function replaceWhenChanged(path: string, current: string, wanted: string): PatchOperation[] {
  return current === wanted ? [] : [{ op: 'replace', path, value: wanted }];
}

function scopePatches(current: string[], wanted: string[]): PatchOperation[] {
  return [
    ...current
      .filter((scope) => !wanted.includes(scope))
      .map((scope): PatchOperation => ({
        op: 'remove',
        path: '/authorizationScopes',
        value: scope,
      })),
    ...wanted
      .filter((scope) => !current.includes(scope))
      .map((scope): PatchOperation => ({ op: 'add', path: '/authorizationScopes', value: scope })),
  ];
}

/**
 * The UpdateMethod operations that save the console's Edit method request form. Only Cognito
 * authorization keeps OAuth scopes, and only an authorizer type keeps an authorizer.
 */
export function methodRequestPatches(
  current: CurrentMethodRequest,
  wanted: MethodRequestInput,
): PatchOperation[] {
  const usesAuthorizer = AUTHORIZER_TYPES.has(wanted.authorizationType);
  const wantedScopes =
    wanted.authorizationType === COGNITO_AUTHORIZATION ? wanted.authorizationScopes : [];
  return [
    ...replaceWhenChanged(
      '/authorizationType',
      current.authorizationType ?? 'NONE',
      wanted.authorizationType,
    ),
    ...replaceWhenChanged(
      '/authorizerId',
      current.authorizerId ?? '',
      usesAuthorizer ? (wanted.authorizerId ?? '') : '',
    ),
    ...scopePatches(current.authorizationScopes ?? [], wantedScopes),
    ...replaceWhenChanged(
      '/apiKeyRequired',
      String(current.apiKeyRequired ?? false),
      String(wanted.apiKeyRequired),
    ),
    ...replaceWhenChanged(
      '/requestValidatorId',
      current.requestValidatorId ?? '',
      wanted.requestValidatorId ?? '',
    ),
    ...replaceWhenChanged('/operationName', current.operationName ?? '', wanted.operationName),
    ...diffMapPatches(
      '/requestParameters',
      booleanMapAsStrings(current.requestParameters ?? {}),
      booleanMapAsStrings(wanted.requestParameters),
    ),
    ...diffMapPatches('/requestModels', current.requestModels ?? {}, wanted.requestModels),
  ];
}

/** Header names in the form become method.response.header.<name> response parameters. */
export function toResponseHeaderParameters<Value>(
  headers: Record<string, Value>,
): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [`${RESPONSE_HEADER_PREFIX}${name}`, value]),
  );
}

export interface MethodResponseInput {
  headers: Record<string, boolean>;
  models: Record<string, string>;
}

/** The UpdateMethodResponse operations that save the Edit method response form. */
export function methodResponsePatches(
  current: {
    responseParameters?: Record<string, boolean>;
    responseModels?: Record<string, string>;
  },
  wanted: MethodResponseInput,
): PatchOperation[] {
  return [
    ...diffMapPatches(
      '/responseParameters',
      booleanMapAsStrings(current.responseParameters ?? {}),
      booleanMapAsStrings(toResponseHeaderParameters(wanted.headers)),
    ),
    ...diffMapPatches('/responseModels', current.responseModels ?? {}, wanted.models),
  ];
}
