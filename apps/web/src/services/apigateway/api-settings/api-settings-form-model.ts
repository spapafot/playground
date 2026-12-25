import { changedFields } from '../../../utils/changed-fields';
import type { HttpApiDetail, RestApiDetail } from '../apigateway-types';
import type {
  HttpApiSettingsInput,
  IpAddressType,
  RestApiSettingsChanges,
  RestApiSettingsInput,
} from './api-settings-api';

const MAX_API_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1024;
/** API Gateway compresses bodies of up to 10 MiB. */
export const MAX_COMPRESSION_SIZE = 10485760;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MEDIA_TYPE_PATTERN = /^[\w.+*-]+\/[\w.+*-]+$/;

export interface ApiSettingsValues {
  name: string;
  description: string;
  ipAddressType: IpAddressType;
  /** The console's "Default endpoint: Active", the opposite of disableExecuteApiEndpoint. */
  defaultEndpointActive: boolean;
}

export interface RestApiSettingsValues extends ApiSettingsValues {
  apiKeySource: 'HEADER' | 'AUTHORIZER';
  compressionEnabled: boolean;
  minimumCompressionSize: string;
  binaryMediaTypes: string[];
}

export interface ApiSettingsErrors {
  name?: string;
  description?: string;
  minimumCompressionSize?: string;
  /** One message per media type row, undefined where the row is fine. */
  binaryMediaTypes: (string | undefined)[];
}

function toIpAddressType(value: string | null): IpAddressType {
  return value === 'dualstack' ? 'dualstack' : 'ipv4';
}

export function httpApiSettingsValues(api: HttpApiDetail): ApiSettingsValues {
  return {
    name: api.name,
    description: api.description ?? '',
    ipAddressType: toIpAddressType(api.ipAddressType),
    defaultEndpointActive: !api.disableExecuteApiEndpoint,
  };
}

export function restApiSettingsValues(api: RestApiDetail): RestApiSettingsValues {
  return {
    name: api.name,
    description: api.description ?? '',
    ipAddressType: toIpAddressType(api.ipAddressType),
    defaultEndpointActive: !api.disableExecuteApiEndpoint,
    apiKeySource: api.apiKeySource === 'AUTHORIZER' ? 'AUTHORIZER' : 'HEADER',
    compressionEnabled: api.minimumCompressionSize !== null,
    minimumCompressionSize: String(api.minimumCompressionSize ?? 0),
    binaryMediaTypes: api.binaryMediaTypes,
  };
}

export function validateApiSettings(values: ApiSettingsValues): ApiSettingsErrors {
  const errors: ApiSettingsErrors = { binaryMediaTypes: [] };
  const name = values.name.trim();
  if (!name) errors.name = 'Enter an API name.';
  else if (name.length > MAX_API_NAME_LENGTH) {
    errors.name = `The name can have up to ${MAX_API_NAME_LENGTH} characters.`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  return errors;
}

export function validateRestApiSettings(values: RestApiSettingsValues): ApiSettingsErrors {
  const errors = validateApiSettings(values);
  const size = values.minimumCompressionSize.trim();
  if (
    values.compressionEnabled &&
    (!WHOLE_NUMBER_PATTERN.test(size) || Number(size) > MAX_COMPRESSION_SIZE)
  ) {
    errors.minimumCompressionSize = `Enter a whole number of bytes from 0 to ${MAX_COMPRESSION_SIZE}.`;
  }
  const trimmedTypes = values.binaryMediaTypes.map((type) => type.trim());
  errors.binaryMediaTypes = trimmedTypes.map((type, index) => {
    if (!MEDIA_TYPE_PATTERN.test(type)) return 'Enter a media type such as image/png.';
    if (trimmedTypes.indexOf(type) !== index) return 'This media type is in the list already.';
    return undefined;
  });
  return errors;
}

export function hasApiSettingsErrors(errors: ApiSettingsErrors): boolean {
  return (
    errors.name !== undefined ||
    errors.description !== undefined ||
    errors.minimumCompressionSize !== undefined ||
    errors.binaryMediaTypes.some((error) => error !== undefined)
  );
}

export function buildHttpApiSettingsInput(values: ApiSettingsValues): HttpApiSettingsInput {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    ipAddressType: values.ipAddressType,
    disableExecuteApiEndpoint: !values.defaultEndpointActive,
  };
}

export function buildRestApiSettingsInput(values: RestApiSettingsValues): RestApiSettingsInput {
  return {
    ...buildHttpApiSettingsInput(values),
    apiKeySource: values.apiKeySource,
    minimumCompressionSize: values.compressionEnabled
      ? Number(values.minimumCompressionSize.trim())
      : null,
    binaryMediaTypes: values.binaryMediaTypes.map((type) => type.trim()),
  };
}

/** What the user changed since the form was opened, or null for nothing. */
export function httpApiSettingsChanges(
  opened: HttpApiDetail,
  values: ApiSettingsValues,
): Partial<HttpApiSettingsInput> | null {
  const changes = changedFields(
    buildHttpApiSettingsInput(httpApiSettingsValues(opened)),
    buildHttpApiSettingsInput(values),
  );
  return Object.keys(changes).length === 0 ? null : changes;
}

export function restApiSettingsChanges(
  opened: RestApiDetail,
  values: RestApiSettingsValues,
): RestApiSettingsChanges | null {
  const changes = changedFields(
    buildRestApiSettingsInput(restApiSettingsValues(opened)),
    buildRestApiSettingsInput(values),
  );
  if (Object.keys(changes).length === 0) return null;
  return changes.binaryMediaTypes
    ? { ...changes, loaded: { binaryMediaTypes: opened.binaryMediaTypes } }
    : changes;
}
