import { request } from '../../../api/client';
import { restApiApiPath } from '../apigateway-api';
import type { RestMethodDetail } from '../apigateway-types';
import type {
  IntegrationResponseInput,
  MethodKey,
  MethodResponseInput,
  UpdateIntegrationRequestInput,
  UpdateIntegrationResponseInput,
  UpdateMethodRequestInput,
  UpdateMethodResponseInput,
} from './rest-method-types';

function methodPath({ apiId, resourceId, httpMethod }: MethodKey): string {
  return `${restApiApiPath(apiId)}/resources/${encodeURIComponent(resourceId)}/methods/${encodeURIComponent(httpMethod)}`;
}

async function sendMethod(
  path: string,
  method: 'PUT' | 'POST',
  input: unknown,
): Promise<RestMethodDetail> {
  const body = await request<{ method: RestMethodDetail }>(path, {
    method,
    body: input,
  });
  return body.method;
}

export const restMethodApi = {
  updateMethodRequest: (key: MethodKey, input: UpdateMethodRequestInput) =>
    sendMethod(`${methodPath(key)}/method-request`, 'PUT', input),
  updateIntegrationRequest: (key: MethodKey, input: UpdateIntegrationRequestInput) =>
    sendMethod(`${methodPath(key)}/integration-request`, 'PUT', input),
  createMethodResponse: (key: MethodKey, statusCode: string, input: MethodResponseInput) =>
    sendMethod(`${methodPath(key)}/method-responses`, 'POST', { statusCode, ...input }),
  updateMethodResponse: (key: MethodKey, statusCode: string, input: UpdateMethodResponseInput) =>
    sendMethod(
      `${methodPath(key)}/method-responses/${encodeURIComponent(statusCode)}`,
      'PUT',
      input,
    ),
  deleteMethodResponse: (key: MethodKey, statusCode: string) =>
    request<void>(`${methodPath(key)}/method-responses/${encodeURIComponent(statusCode)}`, {
      method: 'DELETE',
    }),
  createIntegrationResponse: (
    key: MethodKey,
    statusCode: string,
    input: IntegrationResponseInput,
  ) => sendMethod(`${methodPath(key)}/integration-responses`, 'POST', { statusCode, ...input }),
  updateIntegrationResponse: (
    key: MethodKey,
    statusCode: string,
    input: UpdateIntegrationResponseInput,
  ) =>
    sendMethod(
      `${methodPath(key)}/integration-responses/${encodeURIComponent(statusCode)}`,
      'PUT',
      input,
    ),
  deleteIntegrationResponse: (key: MethodKey, statusCode: string) =>
    request<void>(`${methodPath(key)}/integration-responses/${encodeURIComponent(statusCode)}`, {
      method: 'DELETE',
    }),
};
