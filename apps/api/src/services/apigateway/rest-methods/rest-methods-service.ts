import {
  ConflictException,
  DeleteIntegrationCommand,
  DeleteIntegrationResponseCommand,
  DeleteMethodResponseCommand,
  GetMethodCommand,
  type IntegrationResponse,
  type Method,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodResponseCommand,
  UpdateIntegrationCommand,
  UpdateIntegrationResponseCommand,
  UpdateMethodCommand,
  UpdateMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import {
  ensureRequestValidator,
  type RequestValidatorKind,
  withRequestValidator,
} from '../rest-apis/request-validators.js';
import {
  EMPTY_MODEL,
  isProxyIntegration,
  JSON_CONTENT_TYPE,
  type MethodIntegrationInput,
  type RestMethodDetail,
  SUCCESS_STATUS_CODE,
  toRestMethodDetail,
} from '../rest-apis/rest-api-mappers.js';
import {
  integrationBackendOf,
  integrationRequestPatches,
  type IntegrationRequestInput,
  needsPutIntegration,
  newIntegrationFields,
  storedIntegrationFields,
} from './integration-request.js';
import {
  type ContentHandling,
  integrationResponsePatches,
  type MethodRequestInput,
  type MethodResponseInput,
  methodRequestPatches,
  methodResponsePatches,
  toResponseHeaderParameters,
  type UpdateIntegrationResponseInput,
  type UpdateMethodResponseInput,
} from './method-patches.js';

export interface MethodKey {
  restApiId: string;
  resourceId: string;
  httpMethod: string;
}

const HTTP_CONFLICT = 409;

/** The Edit method request form, with the console's validator choice instead of an ID. */
export type EditMethodRequestInput = Omit<MethodRequestInput, 'requestValidatorId'> & {
  requestValidator?: RequestValidatorKind;
};

export interface IntegrationResponseInput {
  selectionPattern: string;
  contentHandling: ContentHandling | null;
  headerMappings: Record<string, string>;
  templates: Record<string, string>;
}

function conflict(message: string): ConflictException {
  return new ConflictException({ message, $metadata: { httpStatusCode: HTTP_CONFLICT } });
}

/** Editing a REST method after it exists: its request, integration and responses. */
export function createRestMethodsService(context: ApigatewayContext) {
  const { region } = context;
  const getClient = context.rest;

  async function getRawMethod(key: MethodKey): Promise<Method> {
    return getClient().send(new GetMethodCommand(key));
  }

  async function getMethod(key: MethodKey): Promise<RestMethodDetail> {
    return withRequestValidator(
      getClient(),
      key.restApiId,
      toRestMethodDetail(await getRawMethod(key)),
    );
  }

  async function updateMethodRequest(
    key: MethodKey,
    input: EditMethodRequestInput,
  ): Promise<RestMethodDetail> {
    const { requestValidator, loaded, ...settings } = input;
    const current = await getRawMethod(key);
    if (settings.authorization) {
      const { authorizationType, authorizerId, authorizationScopes } = toRestMethodDetail(current);
      assertLoadedState(`The authorization of ${key.httpMethod}`, loaded, {
        authorizationType,
        authorizerId,
        authorizationScopes,
      });
    }
    const requestValidatorId =
      requestValidator &&
      (await ensureRequestValidator(getClient(), key.restApiId, requestValidator));
    const patchOperations = methodRequestPatches(current, { ...settings, requestValidatorId });
    if (patchOperations.length > 0) {
      await getClient().send(new UpdateMethodCommand({ ...key, patchOperations }));
    }
    return getMethod(key);
  }

  async function putIntegrationResponse(
    key: MethodKey,
    statusCode: string,
    response: IntegrationResponse,
  ): Promise<void> {
    await getClient().send(
      new PutIntegrationResponseCommand({
        ...key,
        statusCode,
        selectionPattern: response.selectionPattern,
        contentHandling: response.contentHandling,
        responseParameters: response.responseParameters,
        responseTemplates: response.responseTemplates,
      }),
    );
  }

  /**
   * PutIntegration drops the method's integration responses, so a non-proxy integration gets
   * them back afterwards; one that had none gets the 200 response a new method gets. `onFailure`
   * takes the step that removes an added method response again.
   */
  async function restoreResponses(
    key: MethodKey,
    before: Method,
    onFailure: (undo: () => Promise<unknown>) => void,
  ): Promise<void> {
    const previous = Object.values(before.methodIntegration?.integrationResponses ?? {});
    for (const response of previous) {
      await putIntegrationResponse(key, response.statusCode ?? SUCCESS_STATUS_CODE, response);
    }
    if (previous.length > 0) return;
    if (!before.methodResponses?.[SUCCESS_STATUS_CODE]) {
      await getClient().send(
        new PutMethodResponseCommand({
          ...key,
          statusCode: SUCCESS_STATUS_CODE,
          responseModels: { [JSON_CONTENT_TYPE]: EMPTY_MODEL },
        }),
      );
      onFailure(() =>
        getClient().send(
          new DeleteMethodResponseCommand({ ...key, statusCode: SUCCESS_STATUS_CODE }),
        ),
      );
    }
    await putIntegrationResponse(key, SUCCESS_STATUS_CODE, {});
  }

  /** Puts a former integration and its responses back, or none when there was none. */
  async function putBackIntegration(key: MethodKey, before: Method): Promise<void> {
    if (!before.methodIntegration) {
      await getClient().send(new DeleteIntegrationCommand(key));
      return;
    }
    const { integrationResponses = {} } = before.methodIntegration;
    await getClient().send(
      new PutIntegrationCommand({ ...key, ...storedIntegrationFields(before.methodIntegration) }),
    );
    for (const [statusCode, response] of Object.entries(integrationResponses)) {
      await putIntegrationResponse(key, statusCode, response);
    }
  }

  /** For another type of integration. A failed step puts the former one back. */
  async function replaceIntegration(
    key: MethodKey,
    before: Method,
    integration: MethodIntegrationInput,
    input: IntegrationRequestInput,
  ): Promise<void> {
    await withReportedRollback(
      `Check the integration request and the responses of ${key.httpMethod}.`,
      async (onFailure) => {
        await getClient().send(
          new PutIntegrationCommand({
            ...key,
            ...newIntegrationFields(
              before.methodIntegration ?? {},
              integration,
              input,
              key.httpMethod,
              region,
            ),
          }),
        );
        onFailure(() => putBackIntegration(key, before));
        if (!isProxyIntegration(integration)) await restoreResponses(key, before, onFailure);
      },
    );
  }

  /** Changes only what the input names. The rest of the integration and its responses stay. */
  async function updateIntegrationRequest(
    key: MethodKey,
    input: IntegrationRequestInput,
  ): Promise<RestMethodDetail> {
    const before = await getRawMethod(key);
    const current = before.methodIntegration;
    const { integration, loaded } = input;
    if (integration) {
      assertLoadedState(
        `The integration of ${key.httpMethod}`,
        loaded,
        current ? integrationBackendOf(current) : null,
      );
    }
    if (integration?.type === 'lambda' && integration.grantPermission) {
      await grantApiInvokePermission(context.lambda(), integration.functionArn, key.restApiId);
    }
    if (integration && needsPutIntegration(current, integration)) {
      await replaceIntegration(key, before, integration, input);
      return getMethod(key);
    }
    const patchOperations = integrationRequestPatches(current ?? {}, input, key.httpMethod, region);
    if (patchOperations.length > 0) {
      await getClient().send(new UpdateIntegrationCommand({ ...key, patchOperations }));
    }
    return getMethod(key);
  }

  async function createMethodResponse(
    key: MethodKey,
    statusCode: string,
    input: MethodResponseInput,
  ): Promise<RestMethodDetail> {
    await getClient().send(
      new PutMethodResponseCommand({
        ...key,
        statusCode,
        responseParameters: toResponseHeaderParameters(input.headers),
        responseModels: input.models,
      }),
    );
    return getMethod(key);
  }

  async function updateMethodResponse(
    key: MethodKey,
    statusCode: string,
    input: UpdateMethodResponseInput,
  ): Promise<RestMethodDetail> {
    const current = await getRawMethod(key);
    const response = current.methodResponses?.[statusCode];
    const patchOperations = methodResponsePatches(response ?? {}, input);
    // An unknown status code still goes to the emulator, which answers it with a 404
    if (patchOperations.length > 0 || !response) {
      await getClient().send(
        new UpdateMethodResponseCommand({ ...key, statusCode, patchOperations }),
      );
    }
    return getMethod(key);
  }

  async function deleteMethodResponse(key: MethodKey, statusCode: string): Promise<void> {
    await getClient().send(new DeleteMethodResponseCommand({ ...key, statusCode }));
  }

  /** PutIntegrationResponse overwrites, so create checks first that the code is still free. */
  async function createIntegrationResponse(
    key: MethodKey,
    statusCode: string,
    input: IntegrationResponseInput,
  ): Promise<RestMethodDetail> {
    const current = await getRawMethod(key);
    if (current.methodIntegration?.integrationResponses?.[statusCode]) {
      throw conflict(`An integration response for status code ${statusCode} already exists.`);
    }
    await putIntegrationResponse(key, statusCode, {
      selectionPattern: input.selectionPattern || undefined,
      contentHandling: input.contentHandling ?? undefined,
      responseParameters: toResponseHeaderParameters(input.headerMappings),
      responseTemplates: input.templates,
    });
    return getMethod(key);
  }

  async function updateIntegrationResponse(
    key: MethodKey,
    statusCode: string,
    input: UpdateIntegrationResponseInput,
  ): Promise<RestMethodDetail> {
    const current = await getRawMethod(key);
    const response = current.methodIntegration?.integrationResponses?.[statusCode];
    const patchOperations = integrationResponsePatches(response ?? {}, input);
    // An unknown status code still goes to the emulator, which answers it with a 404
    if (patchOperations.length > 0 || !response) {
      await getClient().send(
        new UpdateIntegrationResponseCommand({ ...key, statusCode, patchOperations }),
      );
    }
    return getMethod(key);
  }

  async function deleteIntegrationResponse(key: MethodKey, statusCode: string): Promise<void> {
    await getClient().send(new DeleteIntegrationResponseCommand({ ...key, statusCode }));
  }

  return {
    updateMethodRequest,
    updateIntegrationRequest,
    createMethodResponse,
    updateMethodResponse,
    deleteMethodResponse,
    createIntegrationResponse,
    updateIntegrationResponse,
    deleteIntegrationResponse,
  };
}

export type RestMethodsService = ReturnType<typeof createRestMethodsService>;
