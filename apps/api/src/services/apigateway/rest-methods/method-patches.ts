import type { IntegrationResponse, PatchOperation } from '@aws-sdk/client-api-gateway';

const RESPONSE_HEADER_PREFIX = 'method.response.header.';
const COGNITO_AUTHORIZATION = 'COGNITO_USER_POOLS';
const AUTHORIZER_TYPES = new Set(['CUSTOM', COGNITO_AUTHORIZATION]);

/** What a form changed in a map: a value for a new or changed key, null for a removed one. */
export type MapChanges<Value> = Record<string, Value | null>;

/** Belong together: an authorizer fits one type, and only Cognito has scopes. */
export interface MethodAuthorization {
  authorizationType: 'NONE' | 'AWS_IAM' | 'CUSTOM' | 'COGNITO_USER_POOLS';
  authorizerId: string | null;
  authorizationScopes: string[];
}

/** Only the settings that change. */
export interface MethodRequestInput {
  authorization?: MethodAuthorization;
  /** The authorization that the form was opened with, to refuse a save from an older one. */
  loaded?: Omit<MethodAuthorization, 'authorizationType'> & { authorizationType: string };
  apiKeyRequired?: boolean;
  requestValidatorId?: string | null;
  operationName?: string;
  requestParameters?: MapChanges<boolean>;
  requestModels?: MapChanges<string>;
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

/** The operations that make the changes in a stored map; the keys they do not name stay. */
export function mapPatches<Value extends string | boolean>(
  basePath: string,
  current: Record<string, Value> = {},
  changes: MapChanges<Value> = {},
): PatchOperation[] {
  return Object.entries(changes).flatMap(([key, value]): PatchOperation[] => {
    const path = `${basePath}/${escapePatchKey(key)}`;
    if (value === null) return key in current ? [{ op: 'remove', path }] : [];
    if (current[key] === value) return [];
    return [{ op: key in current ? 'replace' : 'add', path, value: String(value) }];
  });
}

/** The stored map with the changes, for a call that replaces the whole map. */
export function withMapChanges<Value>(
  current: Record<string, Value> = {},
  changes: MapChanges<Value> = {},
): Record<string, Value> {
  return Object.fromEntries(
    Object.entries({ ...current, ...changes }).filter(
      (entry): entry is [string, Value] => entry[1] !== null,
    ),
  );
}

/** Nothing for a setting that the input leaves out. */
export function replaceWhenChanged(
  path: string,
  current: string,
  wanted: string | undefined,
): PatchOperation[] {
  return wanted === undefined || current === wanted ? [] : [{ op: 'replace', path, value: wanted }];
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

/** Only Cognito keeps OAuth scopes, and only an authorizer type keeps an authorizer. */
function authorizationPatches(
  current: CurrentMethodRequest,
  { authorizationType, authorizerId, authorizationScopes }: MethodAuthorization,
): PatchOperation[] {
  const usesAuthorizer = AUTHORIZER_TYPES.has(authorizationType);
  const usesScopes = authorizationType === COGNITO_AUTHORIZATION;
  return [
    ...replaceWhenChanged(
      '/authorizationType',
      current.authorizationType ?? 'NONE',
      authorizationType,
    ),
    ...replaceWhenChanged(
      '/authorizerId',
      current.authorizerId ?? '',
      usesAuthorizer ? (authorizerId ?? '') : '',
    ),
    ...scopePatches(current.authorizationScopes ?? [], usesScopes ? authorizationScopes : []),
  ];
}

/** The UpdateMethod operations that save the console's Edit method request form. */
export function methodRequestPatches(
  current: CurrentMethodRequest,
  wanted: MethodRequestInput,
): PatchOperation[] {
  return [
    ...(wanted.authorization ? authorizationPatches(current, wanted.authorization) : []),
    ...replaceWhenChanged(
      '/apiKeyRequired',
      String(current.apiKeyRequired ?? false),
      wanted.apiKeyRequired?.toString(),
    ),
    ...replaceWhenChanged(
      '/requestValidatorId',
      current.requestValidatorId ?? '',
      wanted.requestValidatorId === null ? '' : wanted.requestValidatorId,
    ),
    ...replaceWhenChanged('/operationName', current.operationName ?? '', wanted.operationName),
    ...mapPatches('/requestParameters', current.requestParameters, wanted.requestParameters),
    ...mapPatches('/requestModels', current.requestModels, wanted.requestModels),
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

/** Only the headers and models that change. */
export interface UpdateMethodResponseInput {
  headers?: MapChanges<boolean>;
  models?: MapChanges<string>;
}

/** The UpdateMethodResponse operations that save the Edit method response form. */
export function methodResponsePatches(
  current: {
    responseParameters?: Record<string, boolean>;
    responseModels?: Record<string, string>;
  },
  wanted: UpdateMethodResponseInput,
): PatchOperation[] {
  return [
    ...mapPatches(
      '/responseParameters',
      current.responseParameters,
      toResponseHeaderParameters(wanted.headers ?? {}),
    ),
    ...mapPatches('/responseModels', current.responseModels, wanted.models),
  ];
}

export type ContentHandling = 'CONVERT_TO_TEXT' | 'CONVERT_TO_BINARY';

/** Passthrough (null) is stored as no content handling. */
export function contentHandlingPatches(
  current: string | undefined,
  wanted: ContentHandling | null | undefined,
): PatchOperation[] {
  if (wanted !== null) return replaceWhenChanged('/contentHandling', current ?? '', wanted);
  return current ? [{ op: 'remove', path: '/contentHandling' }] : [];
}

/** Only the settings that change. */
export interface UpdateIntegrationResponseInput {
  selectionPattern?: string;
  contentHandling?: ContentHandling | null;
  headerMappings?: MapChanges<string>;
  templates?: MapChanges<string>;
}

/** The UpdateIntegrationResponse operations that save the Edit integration response form. */
export function integrationResponsePatches(
  current: IntegrationResponse,
  wanted: UpdateIntegrationResponseInput,
): PatchOperation[] {
  return [
    ...replaceWhenChanged(
      '/selectionPattern',
      current.selectionPattern ?? '',
      wanted.selectionPattern,
    ),
    ...contentHandlingPatches(current.contentHandling, wanted.contentHandling),
    ...mapPatches(
      '/responseParameters',
      current.responseParameters,
      toResponseHeaderParameters(wanted.headerMappings ?? {}),
    ),
    ...mapPatches('/responseTemplates', current.responseTemplates, wanted.templates),
  ];
}
