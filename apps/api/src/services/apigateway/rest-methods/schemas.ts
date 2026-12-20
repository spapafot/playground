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
const headerName = z.string().regex(HEADER_NAME_PATTERN, 'Enter a valid header name');

export const methodRequestSchema = z.object({
  authorizationType: z.enum(['NONE', 'AWS_IAM', 'CUSTOM', 'COGNITO_USER_POOLS']),
  authorizerId: z.string().min(1).nullable(),
  authorizationScopes: z.array(z.string().trim().min(1).max(MAX_SCOPE_LENGTH)),
  apiKeyRequired: z.boolean(),
  requestValidator: z.enum(REQUEST_VALIDATOR_KINDS),
  operationName: z.string().max(MAX_OPERATION_NAME_LENGTH),
  requestParameters: z.record(
    z.string().regex(METHOD_REQUEST_PARAMETER_PATTERN, 'Enter a method request parameter'),
    z.boolean(),
  ),
  requestModels: z.record(contentType, modelName),
});

export const integrationRequestSchema = z.object({
  integration: methodIntegrationSchema,
  timeoutInMillis: z.number().int().min(MIN_TIMEOUT_MS).max(MAX_TIMEOUT_MS),
  passthroughBehavior: z.enum(['WHEN_NO_MATCH', 'WHEN_NO_TEMPLATES', 'NEVER']),
  contentHandling: z.enum(['CONVERT_TO_TEXT', 'CONVERT_TO_BINARY']).nullable(),
  requestParameters: z.record(
    z
      .string()
      .regex(INTEGRATION_REQUEST_PARAMETER_PATTERN, 'Enter an integration request parameter'),
    z.string().trim().min(1, 'Enter where the value comes from'),
  ),
  requestTemplates: z.record(contentType, z.string()),
});

const methodResponseFields = z.object({
  headers: z.record(headerName, z.boolean()),
  models: z.record(contentType, modelName),
});

export const createMethodResponseSchema = methodResponseFields.extend({ statusCode });
export const updateMethodResponseSchema = methodResponseFields;

const integrationResponseFields = z.object({
  selectionPattern: z.string(),
  contentHandling: z.enum(['CONVERT_TO_TEXT', 'CONVERT_TO_BINARY']).nullable(),
  headerMappings: z.record(headerName, z.string().trim().min(1, 'Enter a mapping value')),
  templates: z.record(contentType, z.string()),
});

export const createIntegrationResponseSchema = integrationResponseFields.extend({ statusCode });
export const updateIntegrationResponseSchema = integrationResponseFields;
