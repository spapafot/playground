import { changedFields } from '../../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../../utils/edited-form';
import { indentJson } from '../../../../utils/json';
import {
  API_KEY_PROVIDER_ARN_PATTERN,
  OAUTH_PROVIDER_ARN_PATTERN,
} from '../../components/provider-arns';
import { editsOf, storedStates } from '../../components/stored-values';
import { formatList, splitList } from '../../components/value-lists';
import {
  formatApiKeyLocation,
  formatJson,
  formatOutboundAuth,
  formatTargetType,
} from '../tools-format';
import type {
  ApiKeyLocation,
  CreateTargetInput,
  OutboundAuth,
  OutboundAuthInput,
  Target,
  TargetConfigurationChanges,
  TargetConfigurationInput,
  TargetType,
  UpdateTargetInput,
} from '../tools-types';

export const TARGET_NAME_CONSTRAINT =
  "Use up to 100 letters, numbers and hyphens (-). Don't use two hyphens in a row.";

const TARGET_NAME_PATTERN = /^([0-9a-zA-Z][-]?){1,100}$/;
const LAMBDA_ARN_PATTERN = /^arn:aws(-[^:]+)?:lambda:[a-z0-9-]+:[0-9]{12}:function:.+$/;
const MCP_ENDPOINT_PATTERN = /^https:\/\/.+/;
const MAX_DESCRIPTION_LENGTH = 200;

export type OpenApiAuthType = 'OAUTH' | 'API_KEY';
export type McpAuthType = 'NONE' | 'OAUTH';

export const EXAMPLE_TOOL_SCHEMA = formatJson([
  {
    name: 'get_weather',
    description: 'Gets the weather for a city',
    inputSchema: {
      type: 'object',
      properties: { city: { type: 'string', description: 'The city name' } },
      required: ['city'],
    },
  },
]);

export const EXAMPLE_OPENAPI_SCHEMA = formatJson({
  openapi: '3.0.0',
  info: { title: 'Weather API', version: '1.0.0' },
  servers: [{ url: 'https://api.example.com' }],
  paths: {
    '/weather': {
      get: {
        operationId: 'getWeather',
        parameters: [{ name: 'city', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'The weather' } },
      },
    },
  },
});

export interface TargetFormValues {
  name: string;
  description: string;
  targetType: TargetType;
  lambdaArn: string;
  toolSchema: string;
  openApiSchema: string;
  endpoint: string;
  openApiAuth: OpenApiAuthType;
  mcpAuth: McpAuthType;
  oauthProviderArn: string;
  apiKeyProviderArn: string;
  /** Comma-separated. */
  scopes: string;
  apiKeyLocation: ApiKeyLocation;
  parameterName: string;
  prefix: string;
  /** The stored schema is an object in S3, which the form has no field for. */
  isSchemaInS3: boolean;
  /** Names an outbound auth that the form has no fields for; null when it has. */
  otherAuth: string | null;
}

export interface TargetFormErrors {
  name: string | null;
  description: string | null;
  lambdaArn: string | null;
  toolSchema: string | null;
  openApiSchema: string | null;
  endpoint: string | null;
  providerArn: string | null;
}

export const INITIAL_TARGET_VALUES: TargetFormValues = {
  name: '',
  description: '',
  targetType: 'LAMBDA',
  lambdaArn: '',
  toolSchema: EXAMPLE_TOOL_SCHEMA,
  openApiSchema: EXAMPLE_OPENAPI_SCHEMA,
  endpoint: '',
  openApiAuth: 'OAUTH',
  mcpAuth: 'NONE',
  oauthProviderArn: '',
  apiKeyProviderArn: '',
  scopes: '',
  apiKeyLocation: 'HEADER',
  parameterName: '',
  prefix: '',
  isSchemaInS3: false,
  otherAuth: null,
};

/** The outbound auth the chosen target type uses: Lambda always uses the gateway's role. */
export function outboundAuthType(values: TargetFormValues): OutboundAuthInput['type'] {
  if (values.targetType === 'LAMBDA') return 'GATEWAY_IAM_ROLE';
  return values.targetType === 'OPEN_API_SCHEMA' ? values.openApiAuth : values.mcpAuth;
}

/** The credential provider of the chosen outbound auth; empty for one that needs none. */
function chosenProviderArn(values: TargetFormValues): string {
  const type = outboundAuthType(values);
  if (type === 'OAUTH') return values.oauthProviderArn;
  return type === 'API_KEY' ? values.apiKeyProviderArn : '';
}

function providerArnError(values: TargetFormValues): string | null {
  const type = outboundAuthType(values);
  const arn = chosenProviderArn(values);
  if (type === 'OAUTH' && !OAUTH_PROVIDER_ARN_PATTERN.test(arn)) {
    return 'Choose an OAuth client or enter its ARN.';
  }
  if (type === 'API_KEY' && !API_KEY_PROVIDER_ARN_PATTERN.test(arn)) {
    return 'Choose an API key or enter its ARN.';
  }
  return null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Whether a schema can be YAML, which the form does not check: JSON has its keys in quotes. */
function isMaybeYaml(text: string): boolean {
  return /^\s*([^\s{[]|\{\s*[^\s"{}[\],]+\s*:)/.test(text);
}

/** Whether an edited schema can be in the format of the stored one, which is not JSON. */
function isInFormatOf(stored: string, text: string): boolean {
  if (isMaybeYaml(text)) return true;
  // Only a YAML parser tells {"openapi": 3.0.0} from broken JSON, so a stored one can stay so
  const start = text.trimStart().charAt(0);
  return start !== '' && start === stored.trimStart().charAt(0) && !isMaybeYaml(stored);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toolSchemaError(text: string): string | null {
  const tools = parseJson(text);
  if (!Array.isArray(tools) || tools.length === 0) {
    return 'Enter a JSON array with at least one tool definition.';
  }
  const complete = tools.every(
    (tool) =>
      isObject(tool) &&
      typeof tool.name === 'string' &&
      typeof tool.description === 'string' &&
      isObject(tool.inputSchema) &&
      typeof tool.inputSchema.type === 'string',
  );
  return complete ? null : 'Each tool needs a name, a description and an inputSchema with a type.';
}

export function validateTargetForm(values: TargetFormValues): TargetFormErrors {
  const type = values.targetType;
  return {
    name: !values.name
      ? 'Enter a target name.'
      : TARGET_NAME_PATTERN.test(values.name)
        ? null
        : TARGET_NAME_CONSTRAINT,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? 'The description can have up to 200 characters.'
        : null,
    lambdaArn:
      type === 'LAMBDA' && !LAMBDA_ARN_PATTERN.test(values.lambdaArn)
        ? 'Enter a Lambda function ARN.'
        : null,
    toolSchema: type === 'LAMBDA' ? toolSchemaError(values.toolSchema) : null,
    openApiSchema:
      type === 'OPEN_API_SCHEMA' && !isObject(parseJson(values.openApiSchema))
        ? 'Enter the OpenAPI document as a JSON object.'
        : null,
    endpoint:
      type === 'MCP_SERVER' && !MCP_ENDPOINT_PATTERN.test(values.endpoint)
        ? 'Enter an https:// URL.'
        : null,
    providerArn: providerArnError(values),
  };
}

function toConfiguration(values: TargetFormValues): TargetConfigurationInput {
  switch (values.targetType) {
    case 'LAMBDA':
      return {
        type: 'LAMBDA',
        lambdaArn: values.lambdaArn,
        toolSchema: JSON.parse(values.toolSchema) as unknown[],
      };
    case 'OPEN_API_SCHEMA':
      return { type: 'OPEN_API_SCHEMA', schema: values.openApiSchema };
    case 'MCP_SERVER':
      return { type: 'MCP_SERVER', endpoint: values.endpoint };
  }
}

function toOutboundAuth(values: TargetFormValues): OutboundAuthInput {
  const type = outboundAuthType(values);
  switch (type) {
    case 'GATEWAY_IAM_ROLE':
    case 'NONE':
      return { type };
    case 'OAUTH':
      return { type, providerArn: values.oauthProviderArn, scopes: splitList(values.scopes) };
    case 'API_KEY':
      return {
        type,
        providerArn: values.apiKeyProviderArn,
        location: values.apiKeyLocation,
        parameterName: values.parameterName || undefined,
        prefix: values.prefix || undefined,
      };
  }
}

/** The request body; call it only once the form has no errors. */
export function toCreateTargetInput(values: TargetFormValues): CreateTargetInput {
  return {
    name: values.name,
    description: values.description || undefined,
    configuration: toConfiguration(values),
    outboundAuth: toOutboundAuth(values),
  };
}

function isSchemaInS3({ configuration }: Target): boolean {
  if (configuration.type === 'LAMBDA') return configuration.toolSchema === null;
  return configuration.type === 'OPEN_API_SCHEMA' && configuration.openApiSchema === null;
}

/** False once the target was given another type elsewhere and the form holds the user's one. */
export function isStoredType({ configuration }: Target, values: TargetFormValues): boolean {
  return configuration.type === values.targetType;
}

/** Without a service to sign for, the role is only what an MCP server without auth stores. */
export function isWithoutAuth({ configuration }: Target, auth: OutboundAuth): boolean {
  return (
    configuration.type === 'MCP_SERVER' && auth.type === 'GATEWAY_IAM_ROLE' && !auth.iamService
  );
}

/** Whether the form has fields for the outbound auth of a stored target. */
function hasEditableAuth(target: Target): boolean {
  const { configuration, outboundAuth } = target;
  const [auth, ...others] = outboundAuth;
  if (others.length > 0) return false;
  switch (configuration.type) {
    case 'LAMBDA':
      return auth?.type === 'GATEWAY_IAM_ROLE';
    case 'OPEN_API_SCHEMA':
      return auth?.type === 'OAUTH' || auth?.type === 'API_KEY';
    case 'MCP_SERVER':
      return !auth || auth.type === 'OAUTH' || isWithoutAuth(target, auth);
    default:
      return false;
  }
}

export function targetFormValues(target: Target): TargetFormValues {
  const { configuration, outboundAuth } = target;
  const [auth] = outboundAuth;
  return {
    name: target.name,
    description: target.description ?? '',
    targetType: configuration.type as TargetType,
    lambdaArn: configuration.lambdaArn ?? '',
    toolSchema: configuration.toolSchema ? formatJson(configuration.toolSchema) : '',
    openApiSchema: indentJson(configuration.openApiSchema ?? ''),
    endpoint: configuration.endpoint ?? '',
    openApiAuth: auth?.type === 'API_KEY' ? 'API_KEY' : 'OAUTH',
    mcpAuth: auth?.type === 'OAUTH' ? 'OAUTH' : 'NONE',
    oauthProviderArn: auth?.type === 'OAUTH' ? (auth.providerArn ?? '') : '',
    apiKeyProviderArn: auth?.type === 'API_KEY' ? (auth.providerArn ?? '') : '',
    scopes: auth && auth.scopes.length > 0 ? formatList(auth.scopes) : '',
    apiKeyLocation: auth?.location === 'QUERY_PARAMETER' ? 'QUERY_PARAMETER' : 'HEADER',
    parameterName: auth?.parameterName ?? '',
    prefix: auth?.prefix ?? '',
    isSchemaInS3: isSchemaInS3(target),
    otherAuth: hasEditableAuth(target)
      ? null
      : outboundAuth.map(({ type }) => formatOutboundAuth(type)).join(', ') ||
        formatOutboundAuth('NONE'),
  };
}

function changedConfiguration(
  opened: TargetFormValues,
  values: TargetFormValues,
): TargetConfigurationChanges | undefined {
  const { lambdaArn, openApiSchema, endpoint } = changedFields(opened, values);
  // By content: another layout of the same definitions is no change
  const { toolSchema } = changedFields(
    { toolSchema: parseJson(opened.toolSchema) },
    { toolSchema: parseJson(values.toolSchema) },
  );
  switch (values.targetType) {
    case 'LAMBDA':
      if (lambdaArn === undefined && toolSchema === undefined) return undefined;
      return {
        type: 'LAMBDA',
        ...(lambdaArn === undefined ? {} : { lambdaArn }),
        ...(toolSchema === undefined ? {} : { toolSchema: toolSchema as unknown[] }),
      };
    case 'OPEN_API_SCHEMA':
      return openApiSchema === undefined
        ? undefined
        : { type: 'OPEN_API_SCHEMA', schema: openApiSchema };
    case 'MCP_SERVER':
      return endpoint === undefined ? undefined : { type: 'MCP_SERVER', endpoint };
    default:
      return undefined;
  }
}

function changedAuth(opened: Target, values: TargetFormValues): OutboundAuthInput | undefined {
  if (values.otherAuth !== null) return undefined;
  const auth = toOutboundAuth(values);
  if (!hasEditableAuth(opened)) return auth;
  const { changed } = changedFields(
    { changed: toOutboundAuth(targetFormValues(opened)) },
    { changed: auth },
  );
  return changed;
}

/** What the user changed since the form was opened with `opened`; empty without a change. */
export function targetChanges(opened: Target, values: TargetFormValues): UpdateTargetInput {
  const openedValues = targetFormValues(opened);
  const { name, description } = changedFields(openedValues, values);
  const configuration = changedConfiguration(openedValues, values);
  const outboundAuth = changedAuth(opened, values);
  return {
    ...(name === undefined ? {} : { name }),
    ...(description === undefined ? {} : { description }),
    ...(configuration ? { configuration } : {}),
    ...(outboundAuth ? { outboundAuth } : {}),
    // What a target calls and the credentials for it make sense only together
    ...(configuration || outboundAuth
      ? { loaded: { configuration: opened.configuration, outboundAuth: opened.outboundAuth } }
      : {}),
  };
}

/**
 * A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing.
 * What a target calls is compared with a target of the same type only, as another type gets all of
 * it. A field that a change elsewhere left empty has to be filled.
 */
export function validateTargetChanges(
  values: TargetFormValues,
  firstOpened: TargetFormValues,
  opened: TargetFormValues,
): TargetFormErrors {
  const errors = validateTargetForm(values);
  const stored = storedStates(firstOpened, opened);
  const ofSameType = stored.filter(({ targetType }) => targetType === values.targetType);
  const hasEdited = editsOf(values, stored);
  const hasEditedUnit = editsOf(values, ofSameType);
  // The API keeps a provider of the wrong type only while it is the stored one
  const hasNewAuth = editsOf(
    values,
    ofSameType.filter((state) => state === opened),
  )('oauthProviderArn', 'apiKeyProviderArn', 'openApiAuth', 'mcpAuth');
  // A schema in YAML was not made by the form, which can still change it
  const isInStoredFormat = ofSameType.some(
    ({ openApiSchema }) =>
      openApiSchema !== '' &&
      parseJson(openApiSchema) === undefined &&
      isInFormatOf(openApiSchema, values.openApiSchema),
  );
  const needsSchema = !values.isSchemaInS3;
  return {
    name: hasEdited('name') ? errors.name : null,
    description: hasEdited('description') ? errors.description : null,
    lambdaArn: hasEditedUnit('lambdaArn') ? errors.lambdaArn : null,
    toolSchema:
      needsSchema && (hasEditedUnit('toolSchema') || !values.toolSchema) ? errors.toolSchema : null,
    openApiSchema:
      needsSchema && (hasEditedUnit('openApiSchema') || !values.openApiSchema) && !isInStoredFormat
        ? errors.openApiSchema
        : null,
    endpoint: hasEditedUnit('endpoint') ? errors.endpoint : null,
    providerArn:
      values.otherAuth === null && (hasNewAuth || !chosenProviderArn(values))
        ? errors.providerArn
        : null,
  };
}

/** What a target calls, its tools and the credentials for it make sense only together. */
const SCHEMA_FIELDS = ['toolSchema', 'openApiSchema', 'isSchemaInS3'] as const;
const AUTH_FIELDS = [
  'openApiAuth',
  'mcpAuth',
  'oauthProviderArn',
  'apiKeyProviderArn',
  'scopes',
  'apiKeyLocation',
  'parameterName',
  'prefix',
  'otherAuth',
] as const;
const TARGET_UNIT = [
  'targetType',
  'lambdaArn',
  'endpoint',
  ...SCHEMA_FIELDS,
  ...AUTH_FIELDS,
] as const satisfies (keyof TargetFormValues)[];

function pick<Values extends object, Field extends keyof Values>(
  values: Values,
  fields: readonly Field[],
): Pick<Values, Field> {
  return Object.fromEntries(fields.map((field) => [field, values[field]])) as Pick<Values, Field>;
}

/** The values of a form whose target was changed elsewhere, with what the user changed. */
export function reapplyTargetEdits(
  opened: TargetFormValues,
  current: TargetFormValues,
  reopened: TargetFormValues,
): TargetFormValues {
  return {
    ...reapplyFields(opened, current, reopened, [TARGET_UNIT]),
    // What the form has no fields for cannot be put back, so it shows what is stored now
    ...(current.isSchemaInS3 ? pick(reopened, SCHEMA_FIELDS) : {}),
    ...(current.otherAuth === null ? {} : pick(reopened, AUTH_FIELDS)),
  };
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeTarget(values: TargetFormValues): FieldTexts {
  const authType = values.otherAuth === null ? outboundAuthType(values) : null;
  const isApiKey = authType === 'API_KEY';
  const schema = (type: TargetType, text: string) => {
    if (values.targetType !== type) return '';
    return values.isSchemaInS3 ? 'An object in Amazon S3' : text;
  };
  return {
    'Target name': values.name,
    Description: values.description,
    'Target type': formatTargetType(values.targetType),
    'Lambda ARN': values.targetType === 'LAMBDA' ? values.lambdaArn : '',
    'Tool schema': schema('LAMBDA', values.toolSchema),
    'OpenAPI schema': schema('OPEN_API_SCHEMA', values.openApiSchema),
    'MCP endpoint': values.targetType === 'MCP_SERVER' ? values.endpoint : '',
    'Outbound Auth': authType ? formatOutboundAuth(authType) : (values.otherAuth ?? ''),
    'Credential provider ARN': authType ? chosenProviderArn(values) : '',
    Scopes: authType === 'OAUTH' ? values.scopes : '',
    Location: isApiKey ? formatApiKeyLocation(values.apiKeyLocation) : '',
    'Parameter name': isApiKey ? values.parameterName : '',
    Prefix: isApiKey ? values.prefix : '',
  };
}
