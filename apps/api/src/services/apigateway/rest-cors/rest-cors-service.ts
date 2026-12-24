import {
  ConflictException,
  GetGatewayResponseCommand,
  GetMethodCommand,
  GetResourceCommand,
  type Method,
  NotFoundException,
  PutGatewayResponseCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
  UpdateMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import { assertLoadedState, changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { REST_METHODS } from '../common-schemas.js';
import {
  EMPTY_MODEL,
  JSON_CONTENT_TYPE,
  SUCCESS_STATUS_CODE,
} from '../rest-apis/rest-api-mappers.js';

const OPTIONS_METHOD = 'OPTIONS';
const ANY_METHOD = 'ANY';
/** What ANY stands for. Browsers know only these names, and take ANY for a method of that name. */
const NAMED_METHODS: string[] = REST_METHODS.filter((method) => method !== ANY_METHOD);
/** Every method for a browser, unless the answer allows credentials. */
const WILDCARD = '*';
const HTTP_CONFLICT = 409;
const MOCK_REQUEST_TEMPLATE = '{"statusCode": 200}';
const RESPONSE_HEADER_PREFIX = 'method.response.header.';
const GATEWAY_HEADER_PREFIX = 'gatewayresponse.header.';
const PROXY_SUFFIX = '_PROXY';
const OPTIONAL_HEADERS = new Set(
  ['Expose-Headers', 'Allow-Credentials', 'Max-Age'].map(
    (name) => `${RESPONSE_HEADER_PREFIX}Access-Control-${name}`,
  ),
);

export type CorsGatewayResponse = 'DEFAULT_4XX' | 'DEFAULT_5XX';

/** What the preflight answer of a resource allows. */
export interface CorsSettings {
  /** The methods that browsers may use, without OPTIONS, or only `*` for every method. */
  methods: string[];
  allowHeaders: string;
  allowOrigin: string;
  exposeHeaders: string;
  maxAge: number | null;
  allowCredentials: boolean;
}

/**
 * The resource's methods that answer `methods` get the CORS headers: its own one, or else its ANY
 * method. OPTIONS is always added.
 */
export interface EnableCorsInput extends CorsSettings {
  gatewayResponses: CorsGatewayResponse[];
  /** What the page was opened with, null for a resource without CORS. */
  loaded?: CorsSettings | null;
}

export interface EnableCorsResult {
  /** Methods that now answer with the CORS headers, OPTIONS included. */
  updatedMethods: string[];
  /** Proxy integrations, whose backend has to send the headers itself. */
  proxyMethods: string[];
}

interface MethodKey {
  restApiId: string;
  resourceId: string;
  httpMethod: string;
}

function literal(value: string): string {
  return `'${value}'`;
}

/** The text of a mapping; one that is no quoted literal, such as a variable, stays as it is. */
function textOf(mapping: string | undefined): string {
  return mapping?.replace(/^'(.*)'$/, '$1') ?? '';
}

/** The methods by the names that browsers know, without OPTIONS, which is always allowed. */
function namedMethods(methods: string[]): string[] {
  const named = methods.flatMap((method) => (method === ANY_METHOD ? NAMED_METHODS : [method]));
  return [...new Set(named)].filter((method) => method && method !== OPTIONS_METHOD);
}

function readMethods(allowMethods: string): string[] {
  const methods = allowMethods.split(',').map((method) => method.trim());
  return methods.includes(WILDCARD) ? [WILDCARD] : namedMethods(methods);
}

/** Null for a resource whose OPTIONS method answers without an allowed origin. */
export function toCorsSettings(options: Method | undefined): CorsSettings | null {
  const mappings =
    options?.methodIntegration?.integrationResponses?.[SUCCESS_STATUS_CODE]?.responseParameters;
  const read = (header: string) => textOf(mappings?.[RESPONSE_HEADER_PREFIX + header]);
  const allowOrigin = read('Access-Control-Allow-Origin');
  if (!allowOrigin) return null;
  const maxAge = read('Access-Control-Max-Age');
  return {
    methods: readMethods(read('Access-Control-Allow-Methods')),
    allowHeaders: read('Access-Control-Allow-Headers'),
    allowOrigin,
    exposeHeaders: read('Access-Control-Expose-Headers'),
    maxAge: maxAge && Number.isInteger(Number(maxAge)) ? Number(maxAge) : null,
    allowCredentials: read('Access-Control-Allow-Credentials') === 'true',
  };
}

/**
 * The page ticks each of `listed`, the methods that it shows, for a stored `*`, so that one stays
 * while all of them are ticked. With credentials browsers take it for a method of that name, so
 * the methods go in by name. A stored method that the page does not show stays as well.
 */
function allowedMethods(
  input: CorsSettings,
  stored: CorsSettings | null,
  listed: string[],
): string[] {
  const storedMethods = stored?.methods ?? [];
  if (!storedMethods.includes(WILDCARD)) {
    return [...input.methods, ...storedMethods.filter((method) => !listed.includes(method))];
  }
  const isEveryMethodTicked = namedMethods(listed).every((method) =>
    input.methods.includes(method),
  );
  return isEveryMethodTicked && !input.allowCredentials ? [WILDCARD] : input.methods;
}

function isProxy(method: Method | undefined): boolean {
  return method?.methodIntegration?.type?.endsWith(PROXY_SUFFIX) ?? false;
}

/** The header values every response carries, the actual requests' as well as the preflight's. */
export function responseCorsHeaders(input: CorsSettings): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': literal(input.allowOrigin),
    ...(input.exposeHeaders
      ? { 'Access-Control-Expose-Headers': literal(input.exposeHeaders) }
      : {}),
    ...(input.allowCredentials ? { 'Access-Control-Allow-Credentials': literal('true') } : {}),
  };
}

/** The preflight's headers: what may be sent, with which methods, and for how long. */
export function preflightCorsHeaders(input: CorsSettings): Record<string, string> {
  const methods = input.methods.includes(WILDCARD)
    ? [WILDCARD]
    : [...namedMethods(input.methods), OPTIONS_METHOD].sort();
  return {
    'Access-Control-Allow-Headers': literal(input.allowHeaders),
    'Access-Control-Allow-Methods': literal(methods.join(',')),
    ...responseCorsHeaders(input),
    ...(input.maxAge === null ? {} : { 'Access-Control-Max-Age': literal(String(input.maxAge)) }),
  };
}

/**
 * The stored mappings with the wanted headers. An optional header that is no longer wanted goes
 * away, and a mapping with the wanted text stays as it is.
 */
function withCorsHeaders(
  stored: Record<string, string> = {},
  wanted: Record<string, string>,
): Record<string, string> {
  const others = Object.entries(stored).filter(
    ([name]) => !(OPTIONAL_HEADERS.has(name) && !(name in wanted)),
  );
  const changed = Object.entries(wanted).filter(
    ([name, mapping]) => textOf(stored[name]) !== textOf(mapping),
  );
  return Object.fromEntries([...others, ...changed]);
}

function prefixKeys<Value>(prefix: string, record: Record<string, Value>): Record<string, Value> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [prefix + key, value]));
}

/** The console's Enable CORS: a mock OPTIONS method plus the headers on the chosen methods. */
export function createRestCorsService(context: ApigatewayContext) {
  const getClient = context.rest;

  /** Declares the headers on the 200 method response and maps them in the integration response. */
  async function addHeaders(key: MethodKey, method: Method, headers: Record<string, string>) {
    const parameters = prefixKeys(RESPONSE_HEADER_PREFIX, headers);
    const methodResponse = method.methodResponses?.[SUCCESS_STATUS_CODE];
    if (!methodResponse) {
      await getClient().send(
        new PutMethodResponseCommand({
          ...key,
          statusCode: SUCCESS_STATUS_CODE,
          responseParameters: Object.fromEntries(
            Object.keys(parameters).map((name) => [name, false]),
          ),
          responseModels: { [JSON_CONTENT_TYPE]: EMPTY_MODEL },
        }),
      );
    } else {
      const missing = Object.keys(parameters).filter(
        (name) => !(name in (methodResponse.responseParameters ?? {})),
      );
      if (missing.length > 0) {
        await getClient().send(
          new UpdateMethodResponseCommand({
            ...key,
            statusCode: SUCCESS_STATUS_CODE,
            patchOperations: missing.map((name) => ({
              op: 'add',
              path: `/responseParameters/${name}`,
              value: 'false',
            })),
          }),
        );
      }
    }
    const integrationResponse =
      method.methodIntegration?.integrationResponses?.[SUCCESS_STATUS_CODE];
    await getClient().send(
      new PutIntegrationResponseCommand({
        ...key,
        statusCode: SUCCESS_STATUS_CODE,
        selectionPattern: integrationResponse?.selectionPattern,
        contentHandling: integrationResponse?.contentHandling,
        responseTemplates: integrationResponse?.responseTemplates,
        responseParameters: withCorsHeaders(integrationResponse?.responseParameters, parameters),
      }),
    );
  }

  /** Creates the mock OPTIONS method when the resource has none yet. */
  async function ensurePreflightMethod(key: MethodKey, existing: Method | undefined) {
    if (!existing) {
      await getClient().send(new PutMethodCommand({ ...key, authorizationType: 'NONE' }));
    }
    if (existing?.methodIntegration) return existing;
    await getClient().send(
      new PutIntegrationCommand({
        ...key,
        type: 'MOCK',
        requestTemplates: { [JSON_CONTENT_TYPE]: MOCK_REQUEST_TEMPLATE },
      }),
    );
    return getClient().send(new GetMethodCommand(key));
  }

  async function addGatewayResponseHeaders(
    restApiId: string,
    responseType: CorsGatewayResponse,
    headers: Record<string, string>,
  ) {
    const current = await getClient().send(
      new GetGatewayResponseCommand({ restApiId, responseType }),
    );
    await getClient().send(
      new PutGatewayResponseCommand({
        restApiId,
        responseType,
        statusCode: current.statusCode,
        responseTemplates: current.responseTemplates,
        responseParameters: {
          ...current.responseParameters,
          ...prefixKeys(GATEWAY_HEADER_PREFIX, headers),
        },
      }),
    );
  }

  async function findMethod(key: MethodKey): Promise<Method | undefined> {
    try {
      return await getClient().send(new GetMethodCommand(key));
    } catch (error) {
      if (error instanceof NotFoundException) return undefined;
      throw error;
    }
  }

  async function getCors(restApiId: string, resourceId: string): Promise<CorsSettings | null> {
    return toCorsSettings(await findMethod({ restApiId, resourceId, httpMethod: OPTIONS_METHOD }));
  }

  async function enableCors(
    restApiId: string,
    resourceId: string,
    input: EnableCorsInput,
  ): Promise<EnableCorsResult> {
    const resource = await getClient().send(new GetResourceCommand({ restApiId, resourceId }));
    const existingMethods = Object.keys(resource.resourceMethods ?? {});
    const hasAnyMethod = existingMethods.includes(ANY_METHOD);
    const unknown = hasAnyMethod
      ? []
      : input.methods.filter((method) => !existingMethods.includes(method));
    if (unknown.length > 0) throw changedSinceOpenedError('The methods of the resource');
    const optionsKey = { restApiId, resourceId, httpMethod: OPTIONS_METHOD };
    const currentOptions = existingMethods.includes(OPTIONS_METHOD)
      ? await getClient().send(new GetMethodCommand(optionsKey))
      : undefined;
    if (isProxy(currentOptions)) {
      throw new ConflictException({
        message:
          'The OPTIONS method of this resource uses a proxy integration, so its backend has to answer preflight requests.',
        $metadata: { httpStatusCode: HTTP_CONFLICT },
      });
    }
    const stored = toCorsSettings(currentOptions);
    assertLoadedState('The CORS settings of the resource', input.loaded, stored);
    const methods = allowedMethods(input, stored, hasAnyMethod ? NAMED_METHODS : existingMethods);
    const options = await ensurePreflightMethod(optionsKey, currentOptions);
    await addHeaders(optionsKey, options, preflightCorsHeaders({ ...input, methods }));

    const result: EnableCorsResult = { updatedMethods: [OPTIONS_METHOD], proxyMethods: [] };
    const answeringMethods = new Set(
      namedMethods(input.methods).map((method) =>
        existingMethods.includes(method) ? method : ANY_METHOD,
      ),
    );
    for (const httpMethod of answeringMethods) {
      const key = { restApiId, resourceId, httpMethod };
      const method = await getClient().send(new GetMethodCommand(key));
      if (isProxy(method)) {
        result.proxyMethods.push(httpMethod);
        continue;
      }
      await addHeaders(key, method, responseCorsHeaders(input));
      result.updatedMethods.push(httpMethod);
    }
    const gatewayHeaders = {
      ...responseCorsHeaders(input),
      'Access-Control-Allow-Headers': literal(input.allowHeaders),
    };
    for (const responseType of input.gatewayResponses) {
      await addGatewayResponseHeaders(restApiId, responseType, gatewayHeaders);
    }
    return result;
  }

  return { getCors, enableCors };
}

export type RestCorsService = ReturnType<typeof createRestCorsService>;
