import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { resourceNameFromArn } from '../eventbridge-format';
import {
  buildCreateConnectionInput,
  type ConnectionFormErrors,
  type ConnectionFormValues,
  createConnectionFormValues,
  validateConnectionForm,
} from './connection-form-model';
import type {
  ApiDestinationDetail,
  ApiDestinationHttpMethod,
  ApiDestinationSettingsInput,
  CreateApiDestinationInput,
  CreateConnectionInput,
} from './integration-types';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const HTTPS_URL = /^https:\/\/\S+$/;
const MAX_DESCRIPTION_LENGTH = 512;
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_RATE_LIMIT_PER_SECOND = 300;
/**
 * What EventBridge applies when no limit is given. UpdateApiDestination keeps a limit that is
 * left out, so an emptied field sends this to clear it.
 */
const DEFAULT_RATE_LIMIT_PER_SECOND = 300;

export const API_DESTINATION_NAME_CONSTRAINT =
  'Up to 64 letters, numbers, periods (.), hyphens (-) and underscores (_).';
export const RATE_LIMIT_CONSTRAINT = `A whole number from 1 to ${MAX_RATE_LIMIT_PER_SECOND}.`;

export type ConnectionChoice = 'existing' | 'new';

export interface ApiDestinationFormValues {
  name: string;
  description: string;
  endpoint: string;
  httpMethod: ApiDestinationHttpMethod;
  /** Empty for EventBridge's default of 300. */
  rateLimitPerSecond: string;
  connectionChoice: ConnectionChoice;
  connectionArn: string;
  newConnection: ConnectionFormValues;
}

export interface ApiDestinationFormErrors {
  name?: string;
  description?: string;
  endpoint?: string;
  rateLimitPerSecond?: string;
  connectionArn?: string;
  newConnection?: ConnectionFormErrors;
}

export function createApiDestinationFormValues(): ApiDestinationFormValues {
  return {
    name: '',
    description: '',
    endpoint: '',
    httpMethod: 'POST',
    rateLimitPerSecond: '',
    connectionChoice: 'existing',
    connectionArn: '',
    newConnection: createConnectionFormValues(),
  };
}

export function apiDestinationToFormValues(
  destination: ApiDestinationDetail,
): ApiDestinationFormValues {
  return {
    ...createApiDestinationFormValues(),
    name: destination.name,
    description: destination.description ?? '',
    endpoint: destination.endpoint,
    httpMethod: destination.httpMethod as ApiDestinationHttpMethod,
    rateLimitPerSecond: destination.rateLimitPerSecond?.toString() ?? '',
    connectionArn: destination.connectionArn,
  };
}

/** The user's changes, put into the API destination as somebody else saved it meanwhile. */
export function reapplyApiDestinationEdits(
  opened: ApiDestinationFormValues,
  current: ApiDestinationFormValues,
  reopened: ApiDestinationFormValues,
): ApiDestinationFormValues {
  // The credentials of the connection are for the endpoint
  return reapplyFields(opened, current, reopened, [
    ['endpoint', 'httpMethod', 'connectionChoice', 'connectionArn', 'newConnection'],
  ]);
}

/** ".../connection/<name>/<ID>" */
function connectionNameFromArn(arn: string): string {
  return arn.split('/')[1] ?? resourceNameFromArn(arn);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeApiDestination(values: ApiDestinationFormValues): FieldTexts {
  return {
    Description: values.description,
    'API destination endpoint': values.endpoint,
    'HTTP method': values.httpMethod,
    'Invocation rate limit per second': values.rateLimitPerSecond,
    Connection:
      values.connectionChoice === 'new'
        ? `${values.newConnection.name} (new)`
        : connectionNameFromArn(values.connectionArn),
  };
}

function rateLimitError(rateLimit: string): string | undefined {
  if (!rateLimit.trim()) return undefined;
  const value = Number(rateLimit);
  return Number.isInteger(value) && value >= 1 && value <= MAX_RATE_LIMIT_PER_SECOND
    ? undefined
    : RATE_LIMIT_CONSTRAINT;
}

function connectionErrors(values: ApiDestinationFormValues): ApiDestinationFormErrors {
  if (values.connectionChoice === 'new') {
    const errors = validateConnectionForm(values.newConnection, null);
    return Object.values(errors).some((error) => error !== undefined)
      ? { newConnection: errors }
      : {};
  }
  return values.connectionArn ? {} : { connectionArn: 'Choose a connection.' };
}

export function validateApiDestinationForm(
  values: ApiDestinationFormValues,
  isEdit: boolean,
): ApiDestinationFormErrors {
  const endpoint = values.endpoint.trim();
  return {
    name: isEdit || NAME_PATTERN.test(values.name) ? undefined : API_DESTINATION_NAME_CONSTRAINT,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `Use up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    endpoint:
      HTTPS_URL.test(endpoint) && endpoint.length <= MAX_ENDPOINT_LENGTH
        ? undefined
        : 'Enter an https:// URL.',
    rateLimitPerSecond: rateLimitError(values.rateLimitPerSecond),
    ...connectionErrors(values),
  };
}

export function hasApiDestinationFormErrors(errors: ApiDestinationFormErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

/** The connection to create first, when the form asks for a new one. */
export function buildNewConnectionInput(
  values: ApiDestinationFormValues,
): CreateConnectionInput | null {
  return values.connectionChoice === 'new'
    ? buildCreateConnectionInput(values.newConnection)
    : null;
}

export function buildApiDestinationSettings(
  values: ApiDestinationFormValues,
  connectionArn: string,
): ApiDestinationSettingsInput {
  const rateLimit = values.rateLimitPerSecond.trim();
  return {
    description: values.description.trim() || undefined,
    connectionArn,
    endpoint: values.endpoint.trim(),
    httpMethod: values.httpMethod,
    rateLimitPerSecond: rateLimit ? Number(rateLimit) : DEFAULT_RATE_LIMIT_PER_SECOND,
  };
}

export function buildCreateApiDestinationInput(
  values: ApiDestinationFormValues,
  connectionArn: string,
): CreateApiDestinationInput {
  return { name: values.name.trim(), ...buildApiDestinationSettings(values, connectionArn) };
}
