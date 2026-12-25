import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { customKeyError } from '../components/custom-key';
import type {
  AuthorizationType,
  ConnectionAuthorizationInput,
  ConnectionDetail,
  ConnectionEdit,
  ConnectionParameter,
  ConnectionParameters,
  CreateConnectionInput,
  OauthHttpMethod,
  ParametersInput,
} from './integration-types';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const HTTPS_URL = /^https:\/\/\S+$/;
// The characters RFC 9110 allows in a header name
const HEADER_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const MAX_DESCRIPTION_LENGTH = 512;
const MAX_VALUE_LENGTH = 512;
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_PARAMETERS_PER_LOCATION = 100;

export const CONNECTION_NAME_CONSTRAINT =
  'Up to 64 letters, numbers, periods (.), hyphens (-) and underscores (_).';
export const SECRET_AGAIN_TEXT = 'Enter the value again: EventBridge does not return it.';

export const AUTHORIZATION_TYPE_LABELS: Record<AuthorizationType, string> = {
  BASIC: 'Basic (Username/Password)',
  OAUTH_CLIENT_CREDENTIALS: 'OAuth Client Credentials',
  API_KEY: 'API Key',
};

export const PARAMETER_LOCATIONS = ['header', 'queryString', 'body'] as const;
export type ParameterLocation = (typeof PARAMETER_LOCATIONS)[number];

export const PARAMETER_LOCATION_LABELS: Record<ParameterLocation, string> = {
  header: 'Header',
  queryString: 'Query string',
  body: 'Body field',
};

const LOCATION_LISTS: Record<ParameterLocation, keyof ConnectionParameters> = {
  header: 'headers',
  queryString: 'queryStrings',
  body: 'bodies',
};

export interface ParameterDraft {
  location: ParameterLocation;
  key: string;
  /** Empty for a secret that is stored: EventBridge does not return it. */
  value: string;
  isSecret: boolean;
}

export interface AuthorizationValues {
  authorizationType: AuthorizationType;
  apiKeyName: string;
  apiKeyValue: string;
  username: string;
  password: string;
  authorizationEndpoint: string;
  oauthHttpMethod: OauthHttpMethod;
  clientId: string;
  clientSecret: string;
  oauthParameters: ParameterDraft[];
  invocationParameters: ParameterDraft[];
}

export interface ConnectionFormValues extends AuthorizationValues {
  name: string;
  description: string;
  /** Whether "Customize encryption settings" is ticked. */
  usesCustomKey: boolean;
  /** Empty while AWS's own key encrypts the secret. */
  kmsKeyIdentifier: string;
}

export interface AuthorizationErrors {
  apiKeyName?: string;
  apiKeyValue?: string;
  username?: string;
  password?: string;
  authorizationEndpoint?: string;
  clientId?: string;
  clientSecret?: string;
  oauthParameters?: string;
  invocationParameters?: string;
}

export interface ConnectionFormErrors extends AuthorizationErrors {
  name?: string;
  description?: string;
  kmsKey?: string;
}

export const EMPTY_AUTHORIZATION: AuthorizationValues = {
  authorizationType: 'API_KEY',
  apiKeyName: '',
  apiKeyValue: '',
  username: '',
  password: '',
  authorizationEndpoint: '',
  oauthHttpMethod: 'POST',
  clientId: '',
  clientSecret: '',
  oauthParameters: [],
  invocationParameters: [],
};

export function createConnectionFormValues(): ConnectionFormValues {
  return {
    ...EMPTY_AUTHORIZATION,
    name: '',
    description: '',
    usesCustomKey: false,
    kmsKeyIdentifier: '',
  };
}

export function createParameterDraft(): ParameterDraft {
  return { location: 'header', key: '', value: '', isSecret: false };
}

function toParameterDrafts(parameters: ConnectionParameters | undefined): ParameterDraft[] {
  if (!parameters) return [];
  return PARAMETER_LOCATIONS.flatMap((location) =>
    parameters[LOCATION_LISTS[location]].map((parameter: ConnectionParameter) => ({
      location,
      key: parameter.key,
      value: parameter.value ?? '',
      isSecret: parameter.isSecret,
    })),
  );
}

function toParametersInput(drafts: ParameterDraft[]): ParametersInput {
  const input: ParametersInput = { headers: [], queryStrings: [], bodies: [] };
  for (const { location, key, value, isSecret } of drafts) {
    input[LOCATION_LISTS[location]].push({ key: key.trim(), value, isSecret });
  }
  return input;
}

export function connectionToFormValues(connection: ConnectionDetail): ConnectionFormValues {
  return {
    name: connection.name,
    description: connection.description ?? '',
    usesCustomKey: Boolean(connection.kmsKeyIdentifier),
    kmsKeyIdentifier: connection.kmsKeyIdentifier ?? '',
    authorizationType: connection.authorizationType ?? EMPTY_AUTHORIZATION.authorizationType,
    apiKeyName: connection.apiKeyName ?? '',
    apiKeyValue: '',
    username: connection.username ?? '',
    password: '',
    authorizationEndpoint: connection.oauth?.authorizationEndpoint ?? '',
    oauthHttpMethod:
      (connection.oauth?.httpMethod as OauthHttpMethod | undefined) ??
      EMPTY_AUTHORIZATION.oauthHttpMethod,
    clientId: connection.oauth?.clientId ?? '',
    clientSecret: '',
    oauthParameters: toParameterDrafts(connection.oauth?.parameters),
    invocationParameters: toParameterDrafts(connection.invocationParameters),
  };
}

/** The fields of the authorization, which EventBridge saves and checks as one. */
const AUTHORIZATION_FIELDS = [
  'authorizationType',
  'apiKeyName',
  'apiKeyValue',
  'username',
  'password',
  'authorizationEndpoint',
  'oauthHttpMethod',
  'clientId',
  'clientSecret',
  'oauthParameters',
  'invocationParameters',
] as const satisfies readonly (keyof AuthorizationValues)[];

/** The user's changes, put into the connection as somebody else saved it meanwhile. */
export function reapplyConnectionEdits(
  opened: ConnectionFormValues,
  current: ConnectionFormValues,
  reopened: ConnectionFormValues,
): ConnectionFormValues {
  return reapplyFields(opened, current, reopened, [
    AUTHORIZATION_FIELDS,
    ['usesCustomKey', 'kmsKeyIdentifier'],
  ]);
}

function describeParameters(drafts: ParameterDraft[]): string {
  return drafts
    .map(({ location, key, value, isSecret }) => {
      const label = PARAMETER_LOCATION_LABELS[location];
      return `${label} ${key}: ${isSecret ? 'a secret value' : value}`;
    })
    .join(', ');
}

/**
 * What the fields say, to name the stored values that a save replaces. EventBridge returns no
 * secret, so only the names of them are here.
 */
export function describeConnection(values: ConnectionFormValues): FieldTexts {
  const type = values.authorizationType;
  const isOauth = type === 'OAUTH_CLIENT_CREDENTIALS';
  return {
    Description: values.description,
    'AWS KMS key': values.usesCustomKey ? values.kmsKeyIdentifier : 'AWS owned key',
    'Authorization type': AUTHORIZATION_TYPE_LABELS[type],
    'API key name': type === 'API_KEY' ? values.apiKeyName : '',
    Username: type === 'BASIC' ? values.username : '',
    'Authorization endpoint': isOauth ? values.authorizationEndpoint : '',
    'HTTP method': isOauth ? values.oauthHttpMethod : '',
    'Client ID': isOauth ? values.clientId : '',
    'OAuth Http Parameters': isOauth ? describeParameters(values.oauthParameters) : '',
    'Invocation Http Parameters': describeParameters(values.invocationParameters),
  };
}

function pickAuthorization(values: AuthorizationValues): AuthorizationValues {
  return {
    authorizationType: values.authorizationType,
    apiKeyName: values.apiKeyName,
    apiKeyValue: values.apiKeyValue,
    username: values.username,
    password: values.password,
    authorizationEndpoint: values.authorizationEndpoint,
    oauthHttpMethod: values.oauthHttpMethod,
    clientId: values.clientId,
    clientSecret: values.clientSecret,
    oauthParameters: values.oauthParameters,
    invocationParameters: values.invocationParameters,
  };
}

/**
 * EventBridge returns no secret, and parameters sent without one lose it. So an edit sends the
 * authorization only when something in it changed, and then needs every secret again.
 */
export function hasAuthorizationChanged(
  values: AuthorizationValues,
  initial: AuthorizationValues,
): boolean {
  return JSON.stringify(pickAuthorization(values)) !== JSON.stringify(pickAuthorization(initial));
}

function requiredError(value: string, label: string): string | undefined {
  if (!value.trim()) return `Enter ${label}.`;
  return value.length > MAX_VALUE_LENGTH ? `Use up to ${MAX_VALUE_LENGTH} characters.` : undefined;
}

function secretError(value: string, label: string, isEdit: boolean): string | undefined {
  if (!value && isEdit) return SECRET_AGAIN_TEXT;
  return requiredError(value, label);
}

function parametersError(drafts: ParameterDraft[], isEdit: boolean): string | undefined {
  for (const location of PARAMETER_LOCATIONS) {
    const count = drafts.filter((draft) => draft.location === location).length;
    if (count > MAX_PARAMETERS_PER_LOCATION) {
      return `Add up to ${MAX_PARAMETERS_PER_LOCATION} parameters of each kind.`;
    }
  }
  for (const { location, key, value, isSecret } of drafts) {
    if (!key.trim() || key.length > MAX_VALUE_LENGTH) {
      return `Enter a key of up to ${MAX_VALUE_LENGTH} characters for every parameter.`;
    }
    if (location === 'header' && !HEADER_NAME.test(key.trim())) {
      return `${key.trim()} is not a valid header name.`;
    }
    if (!value && isSecret && isEdit) return `${key.trim()}: ${SECRET_AGAIN_TEXT}`;
    if (!value || value.length > MAX_VALUE_LENGTH) {
      return `Enter a value of up to ${MAX_VALUE_LENGTH} characters for every parameter.`;
    }
  }
  return undefined;
}

export function validateAuthorization(
  values: AuthorizationValues,
  isEdit: boolean,
): AuthorizationErrors {
  const errors: AuthorizationErrors = {
    invocationParameters: parametersError(values.invocationParameters, isEdit),
  };
  switch (values.authorizationType) {
    case 'API_KEY':
      errors.apiKeyName = requiredError(values.apiKeyName, 'an API key name');
      errors.apiKeyValue = secretError(values.apiKeyValue, 'a value', isEdit);
      break;
    case 'BASIC':
      errors.username = requiredError(values.username, 'a username');
      errors.password = secretError(values.password, 'a password', isEdit);
      break;
    case 'OAUTH_CLIENT_CREDENTIALS': {
      const endpoint = values.authorizationEndpoint.trim();
      errors.authorizationEndpoint =
        HTTPS_URL.test(endpoint) && endpoint.length <= MAX_ENDPOINT_LENGTH
          ? undefined
          : 'Enter an https:// URL.';
      errors.clientId = requiredError(values.clientId, 'a client ID');
      errors.clientSecret = secretError(values.clientSecret, 'a client secret', isEdit);
      errors.oauthParameters = parametersError(values.oauthParameters, isEdit);
      break;
    }
  }
  return errors;
}

export function validateConnectionForm(
  values: ConnectionFormValues,
  initial: ConnectionFormValues | null,
): ConnectionFormErrors {
  const isEdit = initial !== null;
  const checksAuthorization = !isEdit || hasAuthorizationChanged(values, initial);
  return {
    name: isEdit || NAME_PATTERN.test(values.name) ? undefined : CONNECTION_NAME_CONSTRAINT,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `Use up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    kmsKey: customKeyError(values.usesCustomKey, values.kmsKeyIdentifier),
    ...(checksAuthorization ? validateAuthorization(values, isEdit) : {}),
  };
}

export function hasFormErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

export function buildAuthorization(values: AuthorizationValues): ConnectionAuthorizationInput {
  const invocationParameters = toParametersInput(values.invocationParameters);
  switch (values.authorizationType) {
    case 'API_KEY':
      return {
        type: 'API_KEY',
        apiKeyName: values.apiKeyName.trim(),
        apiKeyValue: values.apiKeyValue,
        invocationParameters,
      };
    case 'BASIC':
      return {
        type: 'BASIC',
        username: values.username.trim(),
        password: values.password,
        invocationParameters,
      };
    case 'OAUTH_CLIENT_CREDENTIALS':
      return {
        type: 'OAUTH_CLIENT_CREDENTIALS',
        oauth: {
          authorizationEndpoint: values.authorizationEndpoint.trim(),
          httpMethod: values.oauthHttpMethod,
          clientId: values.clientId.trim(),
          clientSecret: values.clientSecret,
          parameters: toParametersInput(values.oauthParameters),
        },
        invocationParameters,
      };
  }
}

export function buildCreateConnectionInput(values: ConnectionFormValues): CreateConnectionInput {
  return {
    name: values.name.trim(),
    ...buildConnectionSettings(values),
    authorization: buildAuthorization(values),
  };
}

function buildConnectionSettings(values: ConnectionFormValues) {
  return {
    description: values.description.trim() || undefined,
    kmsKeyIdentifier: values.kmsKeyIdentifier || undefined,
  };
}

/** `opened` are the values that `connection` filled the form with. */
export function buildConnectionEdit(
  values: ConnectionFormValues,
  opened: ConnectionFormValues,
  connection: ConnectionDetail,
): ConnectionEdit {
  const { authorizationType, apiKeyName, username, oauth, invocationParameters } = connection;
  return {
    ...buildConnectionSettings(values),
    authorization: hasAuthorizationChanged(values, opened) ? buildAuthorization(values) : undefined,
    loaded: {
      ...buildConnectionSettings(opened),
      authorization: { authorizationType, apiKeyName, username, oauth, invocationParameters },
    },
  };
}
