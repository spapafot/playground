import {
  CreateDeploymentCommand,
  CreateResourceCommand,
  CreateRestApiCommand,
  DeleteMethodCommand,
  DeleteResourceCommand,
  DeleteRestApiCommand,
  DeleteStageCommand,
  GetAccountCommand,
  GetMethodCommand,
  GetRestApiCommand,
  GetStagesCommand,
  GetTagsCommand,
  paginateGetResources,
  paginateGetRestApis,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
  TagResourceCommand,
  TestInvokeMethodCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-api-gateway';
import { diffTags } from '../../shared/tags.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import { grantApiInvokePermission } from '../lambda-permission.js';
import { withRequestValidator } from './request-validators.js';
import {
  type AccountSettings,
  type CreateMethodInput,
  type CreateRestApiInput,
  type DeployInput,
  EMPTY_MODEL,
  isProxyIntegration,
  JSON_CONTENT_TYPE,
  restApiArn,
  type RestApiDetail,
  type RestApiSummary,
  type RestMethodDetail,
  type RestResource,
  type RestStage,
  restStageInvokeUrl,
  SUCCESS_STATUS_CODE,
  type TestInvokeInput,
  type TestInvokeResult,
  toAccountSettings,
  toPutIntegrationInput,
  toRestApiDetail,
  toRestApiSummary,
  toRestMethodDetail,
  toRestResource,
  toRestStage,
} from './rest-api-mappers.js';

export function createRestApiService(context: ApigatewayContext) {
  const { executeApiBaseUrl, region } = context;
  const getClient = context.rest;
  const getLambdaClient = context.lambda;
  async function listRestApis(): Promise<RestApiSummary[]> {
    const apis: RestApiSummary[] = [];
    for await (const page of paginateGetRestApis({ client: getClient() }, {})) {
      apis.push(...(page.items ?? []).map(toRestApiSummary));
    }
    return apis;
  }

  async function getRestApi(restApiId: string): Promise<RestApiDetail> {
    return toRestApiDetail(await getClient().send(new GetRestApiCommand({ restApiId })));
  }

  async function createRestApi(input: CreateRestApiInput): Promise<RestApiDetail> {
    const created = await getClient().send(
      new CreateRestApiCommand({
        name: input.name,
        description: input.description || undefined,
        endpointConfiguration: { types: [input.endpointType], ipAddressType: input.ipAddressType },
        securityPolicy: input.securityPolicy || undefined,
      }),
    );
    return toRestApiDetail(created);
  }

  async function deleteRestApi(restApiId: string): Promise<void> {
    await getClient().send(new DeleteRestApiCommand({ restApiId }));
  }

  async function listResources(restApiId: string): Promise<RestResource[]> {
    const resources: RestResource[] = [];
    const pages = paginateGetResources({ client: getClient() }, { restApiId, embed: ['methods'] });
    for await (const page of pages) {
      resources.push(...(page.items ?? []).map(toRestResource));
    }
    return resources.sort((first, second) => first.path.localeCompare(second.path));
  }

  async function createResource(
    restApiId: string,
    parentId: string,
    pathPart: string,
  ): Promise<RestResource> {
    const created = await getClient().send(
      new CreateResourceCommand({ restApiId, parentId, pathPart }),
    );
    return toRestResource(created);
  }

  async function deleteResource(restApiId: string, resourceId: string): Promise<void> {
    await getClient().send(new DeleteResourceCommand({ restApiId, resourceId }));
  }

  async function getMethod(
    restApiId: string,
    resourceId: string,
    httpMethod: string,
  ): Promise<RestMethodDetail> {
    const method = await getClient().send(
      new GetMethodCommand({ restApiId, resourceId, httpMethod }),
    );
    return withRequestValidator(getClient(), restApiId, toRestMethodDetail(method));
  }

  /** Non-proxy integrations answer through a 200 method and integration response. */
  async function putSuccessResponses(restApiId: string, resourceId: string, httpMethod: string) {
    await getClient().send(
      new PutMethodResponseCommand({
        restApiId,
        resourceId,
        httpMethod,
        statusCode: SUCCESS_STATUS_CODE,
        responseModels: { [JSON_CONTENT_TYPE]: EMPTY_MODEL },
      }),
    );
    await getClient().send(
      new PutIntegrationResponseCommand({
        restApiId,
        resourceId,
        httpMethod,
        statusCode: SUCCESS_STATUS_CODE,
      }),
    );
  }

  /**
   * Creates the method with its integration, as the console's Create method page does. A
   * method whose integration fails is deleted again so it does not stay half-configured.
   */
  async function createMethod(
    restApiId: string,
    resourceId: string,
    input: CreateMethodInput,
  ): Promise<RestMethodDetail> {
    const { httpMethod, integration } = input;
    await getClient().send(
      new PutMethodCommand({ restApiId, resourceId, httpMethod, authorizationType: 'NONE' }),
    );
    try {
      await getClient().send(
        new PutIntegrationCommand({
          restApiId,
          resourceId,
          httpMethod,
          ...toPutIntegrationInput(integration, httpMethod, region),
        }),
      );
      if (!isProxyIntegration(integration)) {
        await putSuccessResponses(restApiId, resourceId, httpMethod);
      }
      if (integration.type === 'lambda' && integration.grantPermission) {
        await grantApiInvokePermission(getLambdaClient(), integration.functionArn, restApiId);
      }
    } catch (error) {
      await getClient().send(new DeleteMethodCommand({ restApiId, resourceId, httpMethod }));
      throw error;
    }
    return getMethod(restApiId, resourceId, httpMethod);
  }

  async function deleteMethod(
    restApiId: string,
    resourceId: string,
    httpMethod: string,
  ): Promise<void> {
    await getClient().send(new DeleteMethodCommand({ restApiId, resourceId, httpMethod }));
  }

  async function testInvokeMethod(
    restApiId: string,
    resourceId: string,
    httpMethod: string,
    input: TestInvokeInput,
  ): Promise<TestInvokeResult> {
    const result = await getClient().send(
      new TestInvokeMethodCommand({
        restApiId,
        resourceId,
        httpMethod,
        pathWithQueryString: input.pathWithQueryString || undefined,
        headers: input.headers,
        body: input.body || undefined,
      }),
    );
    return {
      status: result.status ?? null,
      body: result.body ?? '',
      headers: result.headers ?? {},
      log: result.log ?? '',
      latency: result.latency ?? null,
    };
  }

  async function listStages(restApiId: string): Promise<RestStage[]> {
    const response = await getClient().send(new GetStagesCommand({ restApiId }));
    return (response.item ?? [])
      .map((stage) =>
        toRestStage(stage, restStageInvokeUrl(executeApiBaseUrl, restApiId, stage.stageName ?? '')),
      )
      .sort((first, second) => first.name.localeCompare(second.name));
  }

  /** Deploys to a new or an existing stage; an existing stage moves to the new deployment. */
  async function deploy(restApiId: string, input: DeployInput): Promise<{ deploymentId: string }> {
    const deployment = await getClient().send(
      new CreateDeploymentCommand({
        restApiId,
        stageName: input.stageName,
        stageDescription: input.stageDescription || undefined,
        description: input.description || undefined,
      }),
    );
    return { deploymentId: deployment.id ?? '' };
  }

  async function deleteStage(restApiId: string, stageName: string): Promise<void> {
    await getClient().send(new DeleteStageCommand({ restApiId, stageName }));
  }

  async function getTags(restApiId: string): Promise<Record<string, string>> {
    const response = await getClient().send(
      new GetTagsCommand({ resourceArn: restApiArn(region, restApiId) }),
    );
    return response.tags ?? {};
  }

  /** Replaces the API's tags with the given set, as the console's Manage tags dialog saves. */
  async function setTags(restApiId: string, tags: Record<string, string>): Promise<void> {
    const resourceArn = restApiArn(region, restApiId);
    const { removedKeys, changedTags } = diffTags(await getTags(restApiId), tags);
    if (removedKeys.length > 0) {
      await getClient().send(new UntagResourceCommand({ resourceArn, tagKeys: removedKeys }));
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(new TagResourceCommand({ resourceArn, tags: changedTags }));
    }
  }

  /** Account throttling covers HTTP APIs too, but only the REST API (v1) has GetAccount. */
  async function getAccount(): Promise<AccountSettings> {
    return toAccountSettings(await getClient().send(new GetAccountCommand({})));
  }

  return {
    listRestApis,
    getRestApi,
    createRestApi,
    deleteRestApi,
    listResources,
    createResource,
    deleteResource,
    getMethod,
    createMethod,
    deleteMethod,
    testInvokeMethod,
    listStages,
    deploy,
    deleteStage,
    getTags,
    setTags,
    getAccount,
  };
}

export type RestApiService = ReturnType<typeof createRestApiService>;
