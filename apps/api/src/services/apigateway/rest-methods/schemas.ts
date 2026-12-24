import { z } from 'zod';
import { REQUEST_VALIDATOR_KINDS } from '../rest-apis/request-validators.js';
import { methodIntegrationSchema } from '../rest-apis/schemas.js';

/** API Gateway's limits for a REST integration timeout. */
const MIN_TIMEOUT_MS = 50;
const MAX_TIMEOUT_MS = 29000;
const MAX_OPERATION_NAME_LENGTH = 128;
const MAX_SCOPE_LENGTH = 256;
const STATUS_CODE_PATTERN = /^[1-5]\d\d$/;
const CONTENT_TYPE_PATTERN = /^[\w.+-]+\/[\w.+*-]+$/;
const MODEL_NAME_PATTERN = /^[A-Za-z0-9]+$/;
/** method.request.<path|querystring|header|multivaluequerystring|multivalueheader>.<name> */
const METHOD_REQUEST_PARAMETER_PATTERN =
  /^method\.request\.(path|querystring|header|multivaluequerystring|multivalueheader)\.[^\s.][^\s]*$/;
/** integration.request.<path|querystring|header|multivaluequerystring|multivalueheader>.<name> */
const INTEGRATION_REQUEST_PARAMETER_PATTERN =
  /^integration\.request\.(path|querystring|header|multivaluequerystring|multivalueheader)\.[^\s.][^\s]*$/;
const HEADER_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;

export const statusCode = z
  .string()
  .regex(STATUS_CODE_PATTERN, 'Enter an HTTP status code from 100 to 599');
const contentType = z
  .string()
  .regex(CONTENT_TYPE_PATTERN, 'Enter a content type such as application/json');
const modelName = z.string().regex(MODEL_NAME_PATTERN, 'Model names use only letters and numbers');
const contentHandling = z.enum(['CONVERT_TO_TEXT', 'CONVERT_TO_BINARY']);
const headerName = z.string().regex(HEADER_NAME_PATTERN, 'Enter a valid header name');

/** Only the settings that change; in a map, null removes a key and the other keys stay. */
export const methodRequestSchema = z
  .object({
    authorization: z.object({
      authorizationType: z.enum(['NONE', 'AWS_IAM', 'CUSTOM', 'COGNITO_USER_POOLS']),
      authorizerId: z.string().min(1).nullable(),
      authorizationScopes: z.array(z.string().trim().min(1).max(MAX_SCOPE_LENGTH)),
    }),
    /** The authorization that the form was opened with; its three settings belong together. */
    loaded: z.object({
      authorizationType: z.string(),
      authorizerId: z.string().nullable(),
      authorizationScopes: z.array(z.string()),
    }),
    apiKeyRequired: z.boolean(),
    requestValidator: z.enum(REQUEST_VALIDATOR_KINDS),
    operationName: z.string().max(MAX_OPERATION_NAME_LENGTH),
    requestParameters: z.record(
      z.string().regex(METHOD_REQUEST_PARAMETER_PATTERN, 'Enter a method request parameter'),
      z.boolean().nullable(),
    ),
    requestModels: z.record(contentType, modelName.nullable()),
  })
  .partial();

/** Only the settings that change; in a map, null removes a key and the other keys stay. */
export const integrationRequestSchema = z
  .object({
    integration: methodIntegrationSchema,
    /** The backend that the form was opened with, null for a method without an integration. */
    loaded: z
      .object({
        kind: z.enum(['lambda', 'http', 'vpc-link', 'mock', 'aws', 'other']),
        proxy: z.boolean(),
        httpMethod: z.string().nullable(),
        uri: z.string().nullable(),
        connectionId: z.string().nullable(),
        credentials: z.string().nullable(),
      })
      .nullable(),
    timeoutInMillis: z.number().int().min(MIN_TIMEOUT_MS).max(MAX_TIMEOUT_MS),
    passthroughBehavior: z.enum(['WHEN_NO_MATCH', 'WHEN_NO_TEMPLATES', 'NEVER']),
    contentHandling: contentHandling.nullable(),
    requestParameters: z.record(
      z
        .string()
        .regex(INTEGRATION_REQUEST_PARAMETER_PATTERN, 'Enter an integration request parameter'),
      z.string().trim().min(1, 'Enter where the value comes from').nullable(),
    ),
    requestTemplates: z.record(contentType, z.string().nullable()),
  })
  .partial();

export const createMethodResponseSchema = z.object({
  statusCode,
  headers: z.record(headerName, z.boolean()),
  models: z.record(contentType, modelName),
});

/** Only the headers and models that change, null for a removed one. */
export const updateMethodResponseSchema = z
  .object({
    headers: z.record(headerName, z.boolean().nullable()),
    models: z.record(contentType, modelName.nullable()),
  })
  .partial();

const mappingValue = z.string().trim().min(1, 'Enter a mapping value');

export const createIntegrationResponseSchema = z.object({
  statusCode,
  selectionPattern: z.string(),
  contentHandling: contentHandling.nullable(),
  headerMappings: z.record(headerName, mappingValue),
  templates: z.record(contentType, z.string()),
});

/** Only the settings that change; in a map, null removes a key and the other keys stay. */
export const updateIntegrationResponseSchema = z
  .object({
    selectionPattern: z.string(),
    contentHandling: contentHandling.nullable(),
    headerMappings: z.record(headerName, mappingValue.nullable()),
    templates: z.record(contentType, z.string().nullable()),
  })
  .partial();
