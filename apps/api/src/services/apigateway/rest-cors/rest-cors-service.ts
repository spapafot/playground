import {
  ConflictException,
  GetGatewayResponseCommand,
  GetMethodCommand,
  GetResourceCommand,
  type Method,
  PutGatewayResponseCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
  UpdateMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import type { ApigatewayContext } from '../apigateway-context.js';
import {
  EMPTY_MODEL,
  JSON_CONTENT_TYPE,
  SUCCESS_STATUS_CODE,
} from '../rest-apis/rest-api-mappers.js';

const OPTIONS_METHOD = 'OPTIONS';
const MOCK_REQUEST_TEMPLATE = '{"statusCode": 200}';
const RESPONSE_HEADER_PREFIX = 'method.response.header.';
const GATEWAY_HEADER_PREFIX = 'gatewayresponse.header.';
const PROXY_SUFFIX = '_PROXY';

export type CorsGatewayResponse = 'DEFAULT_4XX' | 'DEFAULT_5XX';

export interface EnableCorsInput {
  gatewayResponses: CorsGatewayResponse[];
  /** The resource's methods that answer with CORS headers; OPTIONS is always added. */
  methods: string[];
  allowHeaders: string;
  allowOrigin: string;
  exposeHeaders: string;
  maxAge: number | null;
  allowCredentials: boolean;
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

function isProxy(method: Method | undefined): boolean {
  return method?.methodIntegration?.type?.endsWith(PROXY_SUFFIX) ?? false;
}

/** The header values every response carries, the actual requests' as well as the preflight's. */
export function responseCorsHeaders(input: EnableCorsInput): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': literal(input.allowOrigin),
    ...(input.exposeHeaders
      ? { 'Access-Control-Expose-Headers': literal(input.exposeHeaders) }
      : {}),
    ...(input.allowCredentials ? { 'Access-Control-Allow-Credentials': literal('true') } : {}),
  };
}

/** The preflight's headers: what may be sent, with which methods, and for how long. */
export function preflightCorsHeaders(input: EnableCorsInput): Record<string, string> {
  const methods = [...new Set([...input.methods, OPTIONS_METHOD])].sort();
  return {
    'Access-Control-Allow-Headers': literal(input.allowHeaders),
    'Access-Control-Allow-Methods': literal(methods.join(',')),
    ...responseCorsHeaders(input),
    ...(input.maxAge === null ? {} : { 'Access-Control-Max-Age': literal(String(input.maxAge)) }),
  };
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
        responseParameters: { ...integrationResponse?.responseParameters, ...parameters },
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

  async function enableCors(
    restApiId: string,
    resourceId: string,
    input: EnableCorsInput,
  ): Promise<EnableCorsResult> {
    const resource = await getClient().send(new GetResourceCommand({ restApiId, resourceId }));
    const existingMethods = Object.keys(resource.resourceMethods ?? {});
    const unknown = input.methods.filter((method) => !existingMethods.includes(method));
    if (unknown.length > 0) {
      throw new ConflictException({
        message: `The resource has no ${unknown.join(', ')} method.`,
        $metadata: {},
      });
    }
    const optionsKey = { restApiId, resourceId, httpMethod: OPTIONS_METHOD };
    const currentOptions = existingMethods.includes(OPTIONS_METHOD)
      ? await getClient().send(new GetMethodCommand(optionsKey))
      : undefined;
    if (isProxy(currentOptions)) {
      throw new ConflictException({
        message:
          'The OPTIONS method of this resource uses a proxy integration, so its backend has to answer preflight requests.',
        $metadata: {},
      });
    }
    const options = await ensurePreflightMethod(optionsKey, currentOptions);
    await addHeaders(optionsKey, options, preflightCorsHeaders(input));

    const result: EnableCorsResult = { updatedMethods: [OPTIONS_METHOD], proxyMethods: [] };
    for (const httpMethod of input.methods.filter((method) => method !== OPTIONS_METHOD)) {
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

  return { enableCors };
}

export type RestCorsService = ReturnType<typeof createRestCorsService>;
