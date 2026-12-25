import { changedFields } from '../../../../utils/changed-fields';
import {
  another,
  type FormUnit,
  named,
  type Rebased,
  rebaseForm,
} from '../../components/rebase-form';
import { formatList, splitList } from '../../components/value-lists';
import {
  formatApiKeyLocation,
  formatJson,
  formatJsonText,
  formatOutboundAuth,
  formatTargetType,
} from '../tools-format';
import type {
  ApiKeyLocation,
  CreateTargetInput,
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
  providerArn: string;
  /** Comma-separated. */
  scopes: string;
  apiKeyLocation: ApiKeyLocation;
  parameterName: string;
  prefix: string;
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
  providerArn: '',
  scopes: '',
  apiKeyLocation: 'HEADER',
  parameterName: '',
  prefix: '',
};

/** The outbound auth the chosen target type uses: Lambda always uses the gateway's role. */
export function outboundAuthType(values: TargetFormValues): OutboundAuthInput['type'] {
  if (values.targetType === 'LAMBDA') return 'GATEWAY_IAM_ROLE';
  return values.targetType === 'OPEN_API_SCHEMA' ? values.openApiAuth : values.mcpAuth;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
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
  const needsProvider =
    outboundAuthType(values) === 'OAUTH' || outboundAuthType(values) === 'API_KEY';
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
    providerArn:
      needsProvider && !values.providerArn.startsWith('arn:')
        ? 'Enter a credential provider ARN.'
        : null,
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
      return { type, providerArn: values.providerArn, scopes: splitList(values.scopes) };
    case 'API_KEY':
      return {
        type,
        providerArn: values.providerArn,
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

/** False when the schema of a Lambda or OpenAPI target is an object in S3. */
export function hasInlineSchema({ configuration }: Target): boolean {
  if (configuration.type === 'LAMBDA') return configuration.toolSchema !== null;
  return configuration.type !== 'OPEN_API_SCHEMA' || configuration.openApiSchema !== null;
}

/** False once the target was given another type elsewhere and the form holds the user's one. */
export function isStoredType({ configuration }: Target, values: TargetFormValues): boolean {
  return configuration.type === values.targetType;
}

/** Whether the form has fields for the outbound auth of a stored target. */
export function hasEditableAuth({ configuration, outboundAuth }: Target): boolean {
  const [auth, ...others] = outboundAuth;
  if (others.length > 0) return false;
  switch (configuration.type) {
    case 'LAMBDA':
      return auth?.type === 'GATEWAY_IAM_ROLE';
    case 'OPEN_API_SCHEMA':
      return auth?.type === 'OAUTH' || auth?.type === 'API_KEY';
    case 'MCP_SERVER':
      // Without a service to sign for, the role is only what a target without authorization stores
      return (
        !auth || auth.type === 'OAUTH' || (auth.type === 'GATEWAY_IAM_ROLE' && !auth.iamService)
      );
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
    openApiSchema: formatJsonText(configuration.openApiSchema ?? ''),
    endpoint: configuration.endpoint ?? '',
    openApiAuth: auth?.type === 'API_KEY' ? 'API_KEY' : 'OAUTH',
    mcpAuth: auth?.type === 'OAUTH' ? 'OAUTH' : 'NONE',
    providerArn: auth?.providerArn ?? '',
    scopes: auth && auth.scopes.length > 0 ? formatList(auth.scopes) : '',
    apiKeyLocation: auth?.location === 'QUERY_PARAMETER' ? 'QUERY_PARAMETER' : 'HEADER',
    parameterName: auth?.parameterName ?? '',
    prefix: auth?.prefix ?? '',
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
  if (isStoredType(opened, values) && !hasEditableAuth(opened)) return undefined;
  const auth = toOutboundAuth(values);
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

/** Checks only what the user changed: a stored setting that stays as it is goes nowhere. */
export function validateTargetChanges(opened: Target, values: TargetFormValues): TargetFormErrors {
  const errors = validateTargetForm(values);
  const changed = changedFields(targetFormValues(opened), values);
  const storedSchema = opened.configuration.openApiSchema ?? '';
  // A schema in YAML was not made by the form, which can still change it
  const isOtherFormat = storedSchema !== '' && parseJson(storedSchema) === undefined;
  return {
    name: 'name' in changed ? errors.name : null,
    description: 'description' in changed ? errors.description : null,
    lambdaArn: 'lambdaArn' in changed ? errors.lambdaArn : null,
    toolSchema: 'toolSchema' in changed ? errors.toolSchema : null,
    openApiSchema:
      'openApiSchema' in changed && !(isOtherFormat && values.openApiSchema.trim())
        ? errors.openApiSchema
        : null,
    endpoint: 'endpoint' in changed ? errors.endpoint : null,
    providerArn: changedAuth(opened, values) ? errors.providerArn : null,
  };
}

const AUTH_FIELDS = [
  'providerArn',
  'scopes',
  'apiKeyLocation',
  'parameterName',
  'prefix',
] as const satisfies (keyof TargetFormValues)[];

const TARGET_UNITS: FormUnit<TargetFormValues>[] = [
  { kind: 'openApiAuth', fields: AUTH_FIELDS },
  { kind: 'mcpAuth', fields: AUTH_FIELDS },
  {
    kind: 'targetType',
    fields: [
      'lambdaArn',
      'toolSchema',
      'openApiSchema',
      'endpoint',
      'openApiAuth',
      'mcpAuth',
      ...AUTH_FIELDS,
    ],
  },
];

/** The user's changes on top of a target that was changed elsewhere while the form was open. */
export function rebaseTargetValues(
  opened: Target,
  values: TargetFormValues,
  stored: Target,
): Rebased<TargetFormValues> {
  const authText = (type: string) => `Outbound auth ${formatOutboundAuth(type)}`;
  const { type } = stored.configuration;
  return rebaseForm(
    targetFormValues(opened),
    values,
    targetFormValues(stored),
    {
      name: named('Target name'),
      description: another('description'),
      targetType: (targetType) => `Target type ${formatTargetType(targetType)}`,
      lambdaArn: named('Lambda ARN'),
      toolSchema: another('tool schema'),
      openApiSchema: another('OpenAPI schema'),
      endpoint: named('MCP endpoint'),
      ...(type === 'OPEN_API_SCHEMA' ? { openApiAuth: authText } : {}),
      ...(type === 'MCP_SERVER' ? { mcpAuth: authText } : {}),
      providerArn: named('Credential provider ARN'),
      scopes: named('Scopes'),
      apiKeyLocation: (location) => `Location ${formatApiKeyLocation(location)}`,
      parameterName: named('Parameter name'),
      prefix: named('Prefix'),
    },
    TARGET_UNITS,
  );
}
