import {
  type Api,
  CreateApiCommand,
  CreateDeploymentCommand,
  CreateIntegrationCommand,
  CreateRouteCommand,
  CreateStageCommand,
  DeleteApiCommand,
  DeleteCorsConfigurationCommand,
  DeleteIntegrationCommand,
  DeleteRouteCommand,
  DeleteRouteSettingsCommand,
  DeleteStageCommand,
  GetApiCommand,
  GetApisCommand,
  GetIntegrationsCommand,
  GetRouteCommand,
  GetRoutesCommand,
  GetStageCommand,
  GetStagesCommand,
  GetTagsCommand,
  ReimportApiCommand,
  type RouteSettings,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateApiCommand,
  UpdateRouteCommand,
  UpdateStageCommand,
} from '@aws-sdk/client-apigatewayv2';
import { diffTags } from '../../shared/tags.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import {
  type CorsInput,
  type CreateHttpApiInput,
  type CreateStageInput,
  HTTP_INTEGRATION_TYPE,
  HTTP_PAYLOAD_FORMAT_VERSION,
  httpApiArn,
  type HttpApiDetail,
  httpApiEndpoint,
  type HttpApiSummary,
  type HttpIntegration,
  type HttpRoute,
  type HttpStage,
  type IntegrationInput,
  LAMBDA_INTEGRATION_TYPE,
  LAMBDA_PAYLOAD_FORMAT_VERSION,
  mergeRouteSettings,
  type ReimportResult,
  type RouteInput,
  type RouteSettingsInput,
  toHttpApiDetail,
  toHttpApiSummary,
  toHttpIntegration,
  toHttpRoute,
  toHttpStage,
  toRouteKey,
  splitRouteKey,
  toTarget,
  type UpdateRouteInput,
  withCorsChanges,
} from './http-api-mappers.js';

/** What the pages show for the method of $default, which has none. */
const ANY_METHOD = 'ANY';

export function createHttpApiService(context: ApigatewayContext) {
  const { executeApiBaseUrl, region } = context;
  const getClient = context.http;
  const getLambdaClient = context.lambda;
  const endpointOf = (apiId: string) => httpApiEndpoint(executeApiBaseUrl, apiId);

  /** GetApis has no paginator in the SDK, so the pages are followed by hand. */
  async function listAllApis(): Promise<Api[]> {
    const apis: Api[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(new GetApisCommand({ NextToken: nextToken }));
      apis.push(...(page.Items ?? []));
      nextToken = page.NextToken;
    } while (nextToken);
    return apis;
  }

  async function listHttpApis(): Promise<HttpApiSummary[]> {
    return (await listAllApis()).map((api) => toHttpApiSummary(api, executeApiBaseUrl));
  }

  async function getHttpApi(apiId: string): Promise<HttpApiDetail> {
    const api = await getClient().send(new GetApiCommand({ ApiId: apiId }));
    return toHttpApiDetail(api, executeApiBaseUrl);
  }

  async function deleteHttpApi(apiId: string): Promise<void> {
    await getClient().send(new DeleteApiCommand({ ApiId: apiId }));
  }

  async function getTags(apiId: string): Promise<Record<string, string>> {
    const response = await getClient().send(
      new GetTagsCommand({ ResourceArn: httpApiArn(region, apiId) }),
    );
    return response.Tags ?? {};
  }

  /** Saves what the user changed between `loaded`, the tags the page was opened with, and `tags`. */
  async function setTags(
    apiId: string,
    tags: Record<string, string>,
    loaded?: Record<string, string>,
  ): Promise<void> {
    const resourceArn = httpApiArn(region, apiId);
    const { removedKeys, changedTags } = diffTags(await getTags(apiId), tags, loaded);
    // A refused tag stops the save before any other tag is gone
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagResourceCommand({ ResourceArn: resourceArn, Tags: changedTags }),
      );
    }
    if (removedKeys.length > 0) {
      await getClient().send(
        new UntagResourceCommand({ ResourceArn: resourceArn, TagKeys: removedKeys }),
      );
    }
  }

  async function updateCors(apiId: string, changes: CorsInput): Promise<HttpApiDetail> {
    const current = await getClient().send(new GetApiCommand({ ApiId: apiId }));
    const updated = await getClient().send(
      new UpdateApiCommand({
        ApiId: apiId,
        CorsConfiguration: withCorsChanges(current.CorsConfiguration, changes),
      }),
    );
    return toHttpApiDetail(updated, executeApiBaseUrl);
  }

  async function deleteCors(apiId: string): Promise<void> {
    await getClient().send(new DeleteCorsConfigurationCommand({ ApiId: apiId }));
  }

  /** Replaces the routes and integrations; the API keeps its ID and stages. */
  async function reimportApi(
    apiId: string,
    body: string,
    failOnWarnings: boolean,
  ): Promise<ReimportResult> {
    const reimported = await getClient().send(
      new ReimportApiCommand({ ApiId: apiId, Body: body, FailOnWarnings: failOnWarnings }),
    );
    return {
      api: toHttpApiDetail(reimported, executeApiBaseUrl),
      warnings: reimported.Warnings ?? [],
    };
  }

  async function createIntegration(
    apiId: string,
    input: IntegrationInput,
  ): Promise<HttpIntegration> {
    if (input.type === 'lambda') {
      const created = await getClient().send(
        new CreateIntegrationCommand({
          ApiId: apiId,
          IntegrationType: LAMBDA_INTEGRATION_TYPE,
          IntegrationUri: input.functionArn,
          PayloadFormatVersion: LAMBDA_PAYLOAD_FORMAT_VERSION,
        }),
      );
      if (input.grantPermission) {
        await grantApiInvokePermission(getLambdaClient(), input.functionArn, apiId);
      }
      return toHttpIntegration(created);
    }
    const created = await getClient().send(
      new CreateIntegrationCommand({
        ApiId: apiId,
        IntegrationType: HTTP_INTEGRATION_TYPE,
        IntegrationMethod: input.method,
        IntegrationUri: input.url,
        PayloadFormatVersion: HTTP_PAYLOAD_FORMAT_VERSION,
      }),
    );
    return toHttpIntegration(created);
  }

  async function createRoute(
    apiId: string,
    route: RouteInput,
    integrationId: string | null,
  ): Promise<HttpRoute> {
    const created = await getClient().send(
      new CreateRouteCommand({
        ApiId: apiId,
        RouteKey: toRouteKey(route),
        Target: integrationId ? toTarget(integrationId) : undefined,
      }),
    );
    return toHttpRoute(created);
  }

  async function createStage(apiId: string, input: CreateStageInput): Promise<HttpStage> {
    const created = await getClient().send(
      new CreateStageCommand({
        ApiId: apiId,
        StageName: input.name,
        AutoDeploy: input.autoDeploy,
        Description: input.description || undefined,
      }),
    );
    return toHttpStage(created, endpointOf(apiId));
  }

  /**
   * The wizard's create: the API, then its integrations, routes and stages, in the order
   * the console uses. A half-built API is deleted again so a failed create leaves nothing.
   */
  async function createHttpApi(input: CreateHttpApiInput): Promise<HttpApiDetail> {
    const api = await getClient().send(
      new CreateApiCommand({
        Name: input.name,
        ProtocolType: 'HTTP',
        IpAddressType: input.ipAddressType,
      }),
    );
    const apiId = api.ApiId ?? '';
    try {
      const integrationIds = new Map<string, string>();
      for (const integration of input.integrations) {
        const created = await createIntegration(apiId, integration);
        integrationIds.set(integration.key, created.id);
      }
      for (const route of input.routes) {
        const integrationId = route.integrationKey
          ? (integrationIds.get(route.integrationKey) ?? null)
          : null;
        await createRoute(apiId, route, integrationId);
      }
      for (const stage of input.stages) {
        await getClient().send(
          new CreateStageCommand({
            ApiId: apiId,
            StageName: stage.name,
            AutoDeploy: stage.autoDeploy,
          }),
        );
      }
    } catch (error) {
      await getClient().send(new DeleteApiCommand({ ApiId: apiId }));
      throw error;
    }
    return toHttpApiDetail(api, executeApiBaseUrl);
  }

  async function listRoutes(apiId: string): Promise<HttpRoute[]> {
    const routes: HttpRoute[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new GetRoutesCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      routes.push(...(page.Items ?? []).map(toHttpRoute));
      nextToken = page.NextToken;
    } while (nextToken);
    return routes;
  }

  /** The stored route key with the changed method, path or both. */
  async function changedRouteKey(
    apiId: string,
    routeId: string,
    input: UpdateRouteInput,
  ): Promise<string | undefined> {
    if (input.method === undefined && input.path === undefined) return undefined;
    const current = await getClient().send(new GetRouteCommand({ ApiId: apiId, RouteId: routeId }));
    const { method, path } = splitRouteKey(current.RouteKey ?? '');
    return toRouteKey({
      method: input.method ?? method ?? ANY_METHOD,
      path: input.path ?? path,
    });
  }

  /** UpdateRoute keeps what it is not given. An empty target takes the integration off. */
  async function updateRoute(
    apiId: string,
    routeId: string,
    input: UpdateRouteInput,
  ): Promise<HttpRoute> {
    const { integrationId } = input;
    const updated = await getClient().send(
      new UpdateRouteCommand({
        ApiId: apiId,
        RouteId: routeId,
        RouteKey: await changedRouteKey(apiId, routeId, input),
        Target: integrationId === null ? '' : integrationId && toTarget(integrationId),
      }),
    );
    return toHttpRoute(updated);
  }

  async function deleteRoute(apiId: string, routeId: string): Promise<void> {
    await getClient().send(new DeleteRouteCommand({ ApiId: apiId, RouteId: routeId }));
  }

  async function listIntegrations(apiId: string): Promise<HttpIntegration[]> {
    const integrations: HttpIntegration[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new GetIntegrationsCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      integrations.push(...(page.Items ?? []).map(toHttpIntegration));
      nextToken = page.NextToken;
    } while (nextToken);
    return integrations;
  }

  async function deleteIntegration(apiId: string, integrationId: string): Promise<void> {
    await getClient().send(
      new DeleteIntegrationCommand({ ApiId: apiId, IntegrationId: integrationId }),
    );
  }

  async function listStages(apiId: string): Promise<HttpStage[]> {
    const stages: HttpStage[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new GetStagesCommand({ ApiId: apiId, NextToken: nextToken }),
      );
      stages.push(...(page.Items ?? []).map((stage) => toHttpStage(stage, endpointOf(apiId))));
      nextToken = page.NextToken;
    } while (nextToken);
    return stages;
  }

  async function getStage(apiId: string, stageName: string): Promise<HttpStage> {
    const stage = await getClient().send(
      new GetStageCommand({ ApiId: apiId, StageName: stageName }),
    );
    return toHttpStage(stage, endpointOf(apiId));
  }

  /** UpdateStage keeps the fields it is not sent, so the route settings survive this. */
  async function updateStage(apiId: string, stageName: string, autoDeploy: boolean): Promise<void> {
    await getClient().send(
      new UpdateStageCommand({ ApiId: apiId, StageName: stageName, AutoDeploy: autoDeploy }),
    );
  }

  async function updateDefaultRouteSettings(
    apiId: string,
    stageName: string,
    input: RouteSettingsInput,
  ): Promise<HttpStage> {
    const current = await getClient().send(
      new GetStageCommand({ ApiId: apiId, StageName: stageName }),
    );
    const updated = await getClient().send(
      new UpdateStageCommand({
        ApiId: apiId,
        StageName: stageName,
        DefaultRouteSettings: mergeRouteSettings(
          `The default route throttling of stage ${stageName}`,
          current.DefaultRouteSettings,
          input,
        ),
      }),
    );
    return toHttpStage(updated, endpointOf(apiId));
  }

  /**
   * The settings of the other routes of a stage. A route that was deleted or got another key leaves
   * its settings on the stage, and UpdateStage refuses a map that names a route the API lacks.
   */
  async function otherRouteSettings(
    apiId: string,
    routeSettings: Record<string, RouteSettings>,
    routeKey: string,
  ): Promise<Record<string, RouteSettings>> {
    const others = Object.entries(routeSettings).filter(([key]) => key !== routeKey);
    if (others.length === 0) return {};
    const routeKeys = new Set((await listRoutes(apiId)).map((route) => route.routeKey));
    return Object.fromEntries(others.filter(([key]) => routeKeys.has(key)));
  }

  /** The whole RouteSettings map is sent, because UpdateStage replaces it. */
  async function updateRouteSettings(
    apiId: string,
    stageName: string,
    routeKey: string,
    input: RouteSettingsInput,
  ): Promise<HttpStage> {
    const current = await getClient().send(
      new GetStageCommand({ ApiId: apiId, StageName: stageName }),
    );
    const routeSettings = current.RouteSettings ?? {};
    const updated = await getClient().send(
      new UpdateStageCommand({
        ApiId: apiId,
        StageName: stageName,
        RouteSettings: {
          ...(await otherRouteSettings(apiId, routeSettings, routeKey)),
          [routeKey]: mergeRouteSettings(
            `The throttling of route ${routeKey}`,
            routeSettings[routeKey],
            input,
          ),
        },
      }),
    );
    return toHttpStage(updated, endpointOf(apiId));
  }

  async function deleteRouteSettings(
    apiId: string,
    stageName: string,
    routeKey: string,
  ): Promise<void> {
    await getClient().send(
      new DeleteRouteSettingsCommand({ ApiId: apiId, StageName: stageName, RouteKey: routeKey }),
    );
  }

  async function deleteStage(apiId: string, stageName: string): Promise<void> {
    await getClient().send(new DeleteStageCommand({ ApiId: apiId, StageName: stageName }));
  }

  async function deployStage(
    apiId: string,
    stageName: string,
    description?: string,
  ): Promise<{ deploymentId: string }> {
    const deployment = await getClient().send(
      new CreateDeploymentCommand({
        ApiId: apiId,
        StageName: stageName,
        Description: description || undefined,
      }),
    );
    return { deploymentId: deployment.DeploymentId ?? '' };
  }

  return {
    listHttpApis,
    getHttpApi,
    createHttpApi,
    deleteHttpApi,
    getTags,
    setTags,
    updateCors,
    deleteCors,
    reimportApi,
    listRoutes,
    createRoute,
    updateRoute,
    deleteRoute,
    listIntegrations,
    createIntegration,
    deleteIntegration,
    listStages,
    getStage,
    createStage,
    updateStage,
    updateDefaultRouteSettings,
    updateRouteSettings,
    deleteRouteSettings,
    deleteStage,
    deployStage,
  };
}

export type HttpApiService = ReturnType<typeof createHttpApiService>;
