import { request } from '../../api/client';
import type {
  AccountSettings,
  ApiSummary,
  CorsInput,
  CreateHttpApiInput,
  CreateHttpStageInput,
  CreateMethodInput,
  CreateRestApiInput,
  CreateRouteInput,
  DeployRestApiInput,
  Deployment,
  HttpApiDetail,
  HttpIntegration,
  HttpRoute,
  HttpStage,
  IntegrationInput,
  ReimportInput,
  ReimportResult,
  RestApiDetail,
  RestMethodDetail,
  RestResource,
  RestStage,
  RouteSettingsInput,
  SaveTagsInput,
  TaggableApiKind,
  TestInvokeInput,
  TestInvokeResult,
  UpdateRouteInput,
} from './apigateway-types';

const API_PATH = '/apigateway';

export function httpApiApiPath(apiId: string): string {
  return `${API_PATH}/http-apis/${encodeURIComponent(apiId)}`;
}

function httpStageApiPath(apiId: string, stageName: string): string {
  return `${httpApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}`;
}

export function restApiApiPath(apiId: string): string {
  return `${API_PATH}/rest-apis/${encodeURIComponent(apiId)}`;
}

function apiTagsApiPath(kind: TaggableApiKind, apiId: string): string {
  return `${kind === 'http' ? httpApiApiPath(apiId) : restApiApiPath(apiId)}/tags`;
}

function restMethodApiPath(apiId: string, resourceId: string, httpMethod: string): string {
  return `${restApiApiPath(apiId)}/resources/${encodeURIComponent(resourceId)}/methods/${encodeURIComponent(httpMethod)}`;
}

export const apigatewayApi = {
  listApis: async (): Promise<ApiSummary[]> => {
    const body = await request<{ apis: ApiSummary[] }>(`${API_PATH}/apis`);
    return body.apis;
  },

  createHttpApi: async (input: CreateHttpApiInput): Promise<HttpApiDetail> => {
    const body = await request<{ api: HttpApiDetail }>(`${API_PATH}/http-apis`, {
      method: 'POST',
      body: input,
    });
    return body.api;
  },

  getHttpApi: async (apiId: string): Promise<HttpApiDetail> => {
    const body = await request<{ api: HttpApiDetail }>(httpApiApiPath(apiId));
    return body.api;
  },

  deleteHttpApi: (apiId: string): Promise<void> =>
    request<void>(httpApiApiPath(apiId), { method: 'DELETE' }),

  getApiTags: async (kind: TaggableApiKind, apiId: string): Promise<Record<string, string>> => {
    const body = await request<{ tags: Record<string, string> }>(apiTagsApiPath(kind, apiId));
    return body.tags;
  },

  /** Replaces the whole tag set of the API; an empty object removes every tag. */
  setApiTags: (kind: TaggableApiKind, apiId: string, input: SaveTagsInput): Promise<void> =>
    request<void>(apiTagsApiPath(kind, apiId), { method: 'PUT', body: input }),

  updateCors: async (apiId: string, input: CorsInput): Promise<HttpApiDetail> => {
    const body = await request<{ api: HttpApiDetail }>(`${httpApiApiPath(apiId)}/cors`, {
      method: 'PUT',
      body: input,
    });
    return body.api;
  },

  deleteCors: (apiId: string): Promise<void> =>
    request<void>(`${httpApiApiPath(apiId)}/cors`, { method: 'DELETE' }),

  reimportApi: (apiId: string, input: ReimportInput): Promise<ReimportResult> =>
    request<ReimportResult>(`${httpApiApiPath(apiId)}/definition`, {
      method: 'PUT',
      body: input,
    }),

  getAccount: async (): Promise<AccountSettings> => {
    const body = await request<{ account: AccountSettings }>(`${API_PATH}/account`);
    return body.account;
  },

  listRoutes: async (apiId: string): Promise<HttpRoute[]> => {
    const body = await request<{ routes: HttpRoute[] }>(`${httpApiApiPath(apiId)}/routes`);
    return body.routes;
  },

  createRoute: async (apiId: string, input: CreateRouteInput): Promise<HttpRoute> => {
    const body = await request<{ route: HttpRoute }>(`${httpApiApiPath(apiId)}/routes`, {
      method: 'POST',
      body: input,
    });
    return body.route;
  },

  /** Answers with the route, which has a new ID after its integration was detached. */
  updateRoute: async (apiId: string, routeId: string, input: UpdateRouteInput) => {
    const body = await request<{ route: HttpRoute }>(
      `${httpApiApiPath(apiId)}/routes/${encodeURIComponent(routeId)}`,
      { method: 'PATCH', body: input },
    );
    return body.route;
  },

  deleteRoute: (apiId: string, routeId: string): Promise<void> =>
    request<void>(`${httpApiApiPath(apiId)}/routes/${encodeURIComponent(routeId)}`, {
      method: 'DELETE',
    }),

  listIntegrations: async (apiId: string): Promise<HttpIntegration[]> => {
    const body = await request<{ integrations: HttpIntegration[] }>(
      `${httpApiApiPath(apiId)}/integrations`,
    );
    return body.integrations;
  },

  createIntegration: async (apiId: string, input: IntegrationInput): Promise<HttpIntegration> => {
    const body = await request<{ integration: HttpIntegration }>(
      `${httpApiApiPath(apiId)}/integrations`,
      { method: 'POST', body: input },
    );
    return body.integration;
  },

  deleteIntegration: (apiId: string, integrationId: string): Promise<void> =>
    request<void>(`${httpApiApiPath(apiId)}/integrations/${encodeURIComponent(integrationId)}`, {
      method: 'DELETE',
    }),

  listHttpStages: async (apiId: string): Promise<HttpStage[]> => {
    const body = await request<{ stages: HttpStage[] }>(`${httpApiApiPath(apiId)}/stages`);
    return body.stages;
  },

  createHttpStage: async (apiId: string, input: CreateHttpStageInput): Promise<HttpStage> => {
    const body = await request<{ stage: HttpStage }>(`${httpApiApiPath(apiId)}/stages`, {
      method: 'POST',
      body: input,
    });
    return body.stage;
  },

  updateHttpStage: (apiId: string, stageName: string, autoDeploy: boolean): Promise<void> =>
    request<void>(`${httpApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}`, {
      method: 'PATCH',
      body: { autoDeploy },
    }),

  deleteHttpStage: (apiId: string, stageName: string): Promise<void> =>
    request<void>(`${httpApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}`, {
      method: 'DELETE',
    }),

  deployHttpStage: async (
    apiId: string,
    stageName: string,
    description?: string,
  ): Promise<Deployment> => {
    const body = await request<{ deployment: Deployment }>(
      `${httpStageApiPath(apiId, stageName)}/deployments`,
      { method: 'POST', body: description ? { description } : {} },
    );
    return body.deployment;
  },

  updateDefaultRouteSettings: async (
    apiId: string,
    stageName: string,
    input: RouteSettingsInput,
  ): Promise<HttpStage> => {
    const body = await request<{ stage: HttpStage }>(
      `${httpStageApiPath(apiId, stageName)}/default-route-settings`,
      { method: 'PUT', body: input },
    );
    return body.stage;
  },

  updateRouteSettings: async (
    apiId: string,
    stageName: string,
    routeKey: string,
    input: RouteSettingsInput,
  ): Promise<HttpStage> => {
    const body = await request<{ stage: HttpStage }>(
      `${httpStageApiPath(apiId, stageName)}/route-settings`,
      { method: 'PUT', body: { routeKey, ...input } },
    );
    return body.stage;
  },

  deleteRouteSettings: (apiId: string, stageName: string, routeKey: string): Promise<void> =>
    request<void>(
      `${httpStageApiPath(apiId, stageName)}/route-settings/${encodeURIComponent(routeKey)}`,
      { method: 'DELETE' },
    ),

  createRestApi: async (input: CreateRestApiInput): Promise<RestApiDetail> => {
    const body = await request<{ restApi: RestApiDetail }>(`${API_PATH}/rest-apis`, {
      method: 'POST',
      body: input,
    });
    return body.restApi;
  },

  getRestApi: async (apiId: string): Promise<RestApiDetail> => {
    const body = await request<{ restApi: RestApiDetail }>(restApiApiPath(apiId));
    return body.restApi;
  },

  deleteRestApi: (apiId: string): Promise<void> =>
    request<void>(restApiApiPath(apiId), { method: 'DELETE' }),

  listResources: async (apiId: string): Promise<RestResource[]> => {
    const body = await request<{ resources: RestResource[] }>(`${restApiApiPath(apiId)}/resources`);
    return body.resources;
  },

  createResource: async (
    apiId: string,
    input: { parentId: string; pathPart: string },
  ): Promise<RestResource> => {
    const body = await request<{ resource: RestResource }>(`${restApiApiPath(apiId)}/resources`, {
      method: 'POST',
      body: input,
    });
    return body.resource;
  },

  deleteResource: (apiId: string, resourceId: string): Promise<void> =>
    request<void>(`${restApiApiPath(apiId)}/resources/${encodeURIComponent(resourceId)}`, {
      method: 'DELETE',
    }),

  getMethod: async (
    apiId: string,
    resourceId: string,
    httpMethod: string,
  ): Promise<RestMethodDetail> => {
    const body = await request<{ method: RestMethodDetail }>(
      restMethodApiPath(apiId, resourceId, httpMethod),
    );
    return body.method;
  },

  createMethod: async (
    apiId: string,
    resourceId: string,
    input: CreateMethodInput,
  ): Promise<RestMethodDetail> => {
    const body = await request<{ method: RestMethodDetail }>(
      `${restApiApiPath(apiId)}/resources/${encodeURIComponent(resourceId)}/methods`,
      { method: 'POST', body: input },
    );
    return body.method;
  },

  deleteMethod: (apiId: string, resourceId: string, httpMethod: string): Promise<void> =>
    request<void>(restMethodApiPath(apiId, resourceId, httpMethod), { method: 'DELETE' }),

  testInvokeMethod: async (
    apiId: string,
    resourceId: string,
    httpMethod: string,
    input: TestInvokeInput,
  ): Promise<TestInvokeResult> => {
    const body = await request<{ result: TestInvokeResult }>(
      `${restMethodApiPath(apiId, resourceId, httpMethod)}/test`,
      { method: 'POST', body: input },
    );
    return body.result;
  },

  listRestStages: async (apiId: string): Promise<RestStage[]> => {
    const body = await request<{ stages: RestStage[] }>(`${restApiApiPath(apiId)}/stages`);
    return body.stages;
  },

  deployRestApi: async (apiId: string, input: DeployRestApiInput): Promise<Deployment> => {
    const body = await request<{ deployment: Deployment }>(`${restApiApiPath(apiId)}/deployments`, {
      method: 'POST',
      body: input,
    });
    return body.deployment;
  },

  deleteRestStage: (apiId: string, stageName: string): Promise<void> =>
    request<void>(`${restApiApiPath(apiId)}/stages/${encodeURIComponent(stageName)}`, {
      method: 'DELETE',
    }),
};
