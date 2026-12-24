import type { RequestValidatorKind, RestMethodDetail } from '../apigateway-types';
import type { RestAuthorizer } from '../rest-authorizers/rest-authorizers-types';
import { changedFields } from '../../../utils/changed-fields';
import { definedChanges, mapChanges } from '../map-changes';
import type {
  AuthorizationType,
  LoadedAuthorization,
  MethodRequestInput,
  UpdateMethodRequestInput,
} from './rest-method-types';

const METHOD_REQUEST_PREFIX = 'method.request.';
const AUTHORIZER_PREFIX = 'authorizer:';
const QUERY_NAME_PATTERN = /^[^\s.&=?#]+$/;
const HEADER_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const CONTENT_TYPE_PATTERN = /^[\w.+-]+\/[\w.+*-]+$/;
const SCOPE_SEPARATOR = /[\s,]+/;
const MAX_OPERATION_NAME_LENGTH = 128;

export interface ParameterRow {
  name: string;
  required: boolean;
}

export interface ModelRow {
  contentType: string;
  model: string;
}

export interface MethodRequestValues {
  /** NONE, AWS_IAM or authorizer:<id>, the options of the Authorization select. */
  authorization: string;
  /** OAuth scopes of a Cognito authorizer, separated by spaces or commas. */
  authorizationScopes: string;
  requestValidator: RequestValidatorKind;
  apiKeyRequired: boolean;
  operationName: string;
  queryParameters: ParameterRow[];
  headers: ParameterRow[];
  requestBody: ModelRow[];
  /** Path parameters come from the resource path; the form keeps them as they are. */
  otherParameters: Record<string, boolean>;
}

export interface MethodRequestErrors {
  authorization?: string;
  operationName?: string;
  queryParameters: (string | undefined)[];
  headers: (string | undefined)[];
  requestBody: (string | undefined)[];
}

export const REQUEST_VALIDATOR_OPTIONS: { value: RequestValidatorKind; label: string }[] = [
  { value: 'NONE', label: 'None' },
  { value: 'BODY', label: 'Validate body' },
  { value: 'PARAMETERS', label: 'Validate query string parameters and headers' },
  {
    value: 'BODY_AND_PARAMETERS',
    label: 'Validate body, query string parameters, and headers',
  },
];

export function authorizerOptionValue(authorizerId: string): string {
  return `${AUTHORIZER_PREFIX}${authorizerId}`;
}

function rowsFor(parameters: Record<string, boolean>, location: string): ParameterRow[] {
  const prefix = `${METHOD_REQUEST_PREFIX}${location}.`;
  return Object.entries(parameters)
    .filter(([parameter]) => parameter.startsWith(prefix))
    .map(([parameter, required]) => ({ name: parameter.slice(prefix.length), required }));
}

export function methodRequestValuesFrom(method: RestMethodDetail): MethodRequestValues {
  const usesAuthorizer =
    method.authorizationType === 'CUSTOM' || method.authorizationType === 'COGNITO_USER_POOLS';
  const queryPrefix = `${METHOD_REQUEST_PREFIX}querystring.`;
  const headerPrefix = `${METHOD_REQUEST_PREFIX}header.`;
  return {
    authorization:
      usesAuthorizer && method.authorizerId
        ? authorizerOptionValue(method.authorizerId)
        : method.authorizationType === 'AWS_IAM'
          ? 'AWS_IAM'
          : 'NONE',
    authorizationScopes: method.authorizationScopes.join(' '),
    requestValidator: method.requestValidator,
    apiKeyRequired: method.apiKeyRequired,
    operationName: method.operationName ?? '',
    queryParameters: rowsFor(method.requestParameters, 'querystring'),
    headers: rowsFor(method.requestParameters, 'header'),
    requestBody: Object.entries(method.requestModels).map(([contentType, model]) => ({
      contentType,
      model,
    })),
    otherParameters: Object.fromEntries(
      Object.entries(method.requestParameters).filter(
        ([parameter]) => !parameter.startsWith(queryPrefix) && !parameter.startsWith(headerPrefix),
      ),
    ),
  };
}

function rowErrors<Row>(
  rows: Row[],
  keyOf: (row: Row) => string,
  validate: (row: Row) => string | undefined,
): (string | undefined)[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const error = validate(row);
    if (error) return error;
    const key = keyOf(row).trim();
    if (seen.has(key)) return `${key} is already in the list.`;
    seen.add(key);
    return undefined;
  });
}

export function validateMethodRequest(
  values: MethodRequestValues,
  authorizers: RestAuthorizer[],
): MethodRequestErrors {
  const errors: MethodRequestErrors = {
    queryParameters: rowErrors(
      values.queryParameters,
      (row) => row.name,
      (row) =>
        QUERY_NAME_PATTERN.test(row.name.trim())
          ? undefined
          : 'Enter a name without spaces or the characters . & = ? #.',
    ),
    headers: rowErrors(
      values.headers,
      (row) => row.name.toLowerCase(),
      (row) => (HEADER_NAME_PATTERN.test(row.name.trim()) ? undefined : 'Enter a header name.'),
    ),
    requestBody: rowErrors(
      values.requestBody,
      (row) => row.contentType,
      (row) => {
        if (!CONTENT_TYPE_PATTERN.test(row.contentType.trim())) {
          return 'Enter a content type such as application/json.';
        }
        return row.model ? undefined : 'Choose a model.';
      },
    ),
  };
  if (
    values.authorization.startsWith(AUTHORIZER_PREFIX) &&
    !authorizers.some((authorizer) => authorizerOptionValue(authorizer.id) === values.authorization)
  ) {
    errors.authorization = 'Choose an authorizer of this API.';
  }
  if (values.operationName.trim().length > MAX_OPERATION_NAME_LENGTH) {
    errors.operationName = `The operation name can have up to ${MAX_OPERATION_NAME_LENGTH} characters.`;
  }
  return errors;
}

export function hasMethodRequestErrors(errors: MethodRequestErrors): boolean {
  return (
    errors.authorization !== undefined ||
    errors.operationName !== undefined ||
    [...errors.queryParameters, ...errors.headers, ...errors.requestBody].some(Boolean)
  );
}

function authorizationTypeOf(
  authorization: string,
  authorizers: RestAuthorizer[],
): { authorizationType: AuthorizationType; authorizer: RestAuthorizer | undefined } {
  if (authorization === 'AWS_IAM') return { authorizationType: 'AWS_IAM', authorizer: undefined };
  const authorizer = authorizers.find(
    (candidate) => authorizerOptionValue(candidate.id) === authorization,
  );
  if (!authorizer) return { authorizationType: 'NONE', authorizer: undefined };
  return {
    authorizationType: authorizer.type === 'COGNITO_USER_POOLS' ? 'COGNITO_USER_POOLS' : 'CUSTOM',
    authorizer,
  };
}

export function isCognitoAuthorization(
  authorization: string,
  authorizers: RestAuthorizer[],
): boolean {
  return authorizationTypeOf(authorization, authorizers).authorizationType === 'COGNITO_USER_POOLS';
}

export function buildMethodRequestInput(
  values: MethodRequestValues,
  authorizers: RestAuthorizer[],
): MethodRequestInput {
  const { authorizationType, authorizer } = authorizationTypeOf(values.authorization, authorizers);
  const parameters: Record<string, boolean> = { ...values.otherParameters };
  for (const row of values.queryParameters) {
    parameters[`${METHOD_REQUEST_PREFIX}querystring.${row.name.trim()}`] = row.required;
  }
  for (const row of values.headers) {
    parameters[`${METHOD_REQUEST_PREFIX}header.${row.name.trim()}`] = row.required;
  }
  return {
    authorizationType,
    authorizerId: authorizer?.id ?? null,
    authorizationScopes:
      authorizationType === 'COGNITO_USER_POOLS'
        ? values.authorizationScopes.split(SCOPE_SEPARATOR).filter(Boolean)
        : [],
    apiKeyRequired: values.apiKeyRequired,
    requestValidator: values.requestValidator,
    operationName: values.operationName.trim(),
    requestParameters: parameters,
    requestModels: Object.fromEntries(
      values.requestBody.map((row) => [row.contentType.trim(), row.model]),
    ),
  };
}

export function loadedAuthorizationOf(method: RestMethodDetail): LoadedAuthorization {
  const { authorizationType, authorizerId, authorizationScopes } = method;
  return { authorizationType, authorizerId, authorizationScopes };
}

/**
 * What the user changed since the form was opened, or null when that is nothing. The type, the
 * authorizer and the scopes belong together, so they go with the `stored` ones: the API refuses
 * them once those changed elsewhere.
 */
export function methodRequestChanges(
  opened: MethodRequestInput,
  edited: MethodRequestInput,
  stored: LoadedAuthorization,
): UpdateMethodRequestInput | null {
  const authorizationOf = (input: MethodRequestInput) => ({
    authorizationType: input.authorizationType,
    authorizerId: input.authorizerId,
    authorizationScopes: input.authorizationScopes,
  });
  const settingsOf = (input: MethodRequestInput) => ({
    authorization: authorizationOf(input),
    apiKeyRequired: input.apiKeyRequired,
    requestValidator: input.requestValidator,
    operationName: input.operationName,
  });
  const settings = changedFields(settingsOf(opened), settingsOf(edited));
  return definedChanges<UpdateMethodRequestInput>({
    ...settings,
    loaded: settings.authorization && stored,
    requestParameters: mapChanges(opened.requestParameters, edited.requestParameters),
    requestModels: mapChanges(opened.requestModels, edited.requestModels),
  });
}

/** "Lambda", "Cognito" or the type, for the Authorization select and the settings. */
export function formatAuthorizerType(type: string): string {
  if (type === 'COGNITO_USER_POOLS') return 'Cognito';
  if (type === 'TOKEN' || type === 'REQUEST') return 'Lambda';
  return type;
}

/** "None", "AWS IAM", or the authorizer by its name, such as "pool-check (Cognito)". */
export function formatMethodAuthorization(
  {
    authorizationType,
    authorizerId,
  }: Pick<LoadedAuthorization, 'authorizationType' | 'authorizerId'>,
  authorizers: RestAuthorizer[] = [],
): string {
  if (authorizationType === 'NONE') return 'None';
  if (authorizationType === 'AWS_IAM') return 'AWS IAM';
  const authorizer = authorizers.find((candidate) => candidate.id === authorizerId);
  if (!authorizer) return authorizerId ?? authorizationType;
  return `${authorizer.name} (${formatAuthorizerType(authorizer.type)})`;
}
