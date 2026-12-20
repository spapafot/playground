import type { IncomingHttpHeaders } from 'node:http';
import https from 'node:https';
import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { CreateRoleCommand, DeleteRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { ApiSummary } from './apis/apis-service.js';
import type {
  HttpApiDetail,
  HttpIntegration,
  HttpRoute,
  HttpStage,
} from './http-apis/http-api-mappers.js';
import type {
  AccountSettings,
  RestMethodDetail,
  RestResource,
  RestStage,
  TestInvokeResult,
} from './rest-apis/rest-api-mappers.js';

const NAME_PREFIX = 'lc-apigw';
// Since release 1.0.1111 CreateFunction needs a role that exists and trusts Lambda
const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
const RUNTIME = 'nodejs22.x';
const ACTIVE_POLL_ATTEMPTS = 20;
const ACTIVE_POLL_INTERVAL_MS = 250;
const HANDLER_SOURCE = `export const handler = async (event) => ({
  statusCode: 200,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ hello: 'from lambda', path: event.rawPath ?? event.path }),
});
`;

interface InvokeResponse {
  status: number;
  body: string;
  headers: IncomingHttpHeaders;
}

const app = liveApp();
const config = loadConfig();
// Read lazily: the session files are missing when the emulator is down and the tests skip
const connection = new EmulatorConnection(config);
let lambdaClient: LambdaClient | undefined;

function getLambdaClient(): LambdaClient {
  const session = connection.getSession();
  lambdaClient ??= new LambdaClient({
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  });
  return lambdaClient;
}

function getIamClient(): IAMClient {
  const session = connection.getSession();
  return new IAMClient({
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  });
}
const functionName = uniqueName(NAME_PREFIX);
const roleName = uniqueName(`${NAME_PREFIX}-role`);
let functionArn = '';
const createdHttpApiIds: string[] = [];
const createdRestApiIds: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<T>(response: Response, expectedStatus: number): Promise<T> {
  const text = await response.text();
  expect(response.status, text).toBe(expectedStatus);
  return JSON.parse(text) as T;
}

/** Saves the full tag set through the route and checks that GET answers exactly that set. */
async function expectTagsSaved(tagsPath: string, tags: Record<string, string>): Promise<void> {
  const saved = await sendJson(tagsPath, 'PUT', { tags });
  expect(saved.status, await saved.text()).toBe(204);
  const read = await readJson<{ tags: Record<string, string> }>(await app.request(tagsPath), 200);
  expect(read.tags).toEqual(tags);
}

/** A real call to a deployed API, from this machine, trusting the emulator's CA. */
function invokeDeployedApi(
  url: string,
  headers: Record<string, string> = {},
): Promise<InvokeResponse> {
  return new Promise((resolve, reject) => {
    const options = { agent: connection.getSession().httpsAgent, headers };
    const request = https.get(url, options, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => (body += chunk));
      response.on('end', () =>
        resolve({ status: response.statusCode ?? 0, body, headers: response.headers }),
      );
    });
    request.on('error', reject);
  });
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitUntilActive(name: string): Promise<void> {
  for (let attempt = 0; attempt < ACTIVE_POLL_ATTEMPTS; attempt += 1) {
    const configuration = await getLambdaClient().send(
      new GetFunctionConfigurationCommand({ FunctionName: name }),
    );
    if (configuration.State === 'Active') return;
    await wait(ACTIVE_POLL_INTERVAL_MS);
  }
  throw new Error(`Function ${name} did not become active`);
}

describeLive('API Gateway against the emulator', () => {
  beforeAll(async () => {
    const { Role } = await getIamClient().send(
      new CreateRoleCommand({ RoleName: roleName, AssumeRolePolicyDocument: LAMBDA_TRUST_POLICY }),
    );
    const created = await getLambdaClient().send(
      new CreateFunctionCommand({
        FunctionName: functionName,
        Runtime: RUNTIME,
        Role: Role?.Arn,
        Handler: 'index.handler',
        Code: { ZipFile: zipSync({ 'index.mjs': strToU8(HANDLER_SOURCE) }) },
      }),
    );
    functionArn = created.FunctionArn ?? '';
    await waitUntilActive(functionName);
  });

  afterAll(async () => {
    for (const apiId of createdHttpApiIds) {
      await app.request(`/api/apigateway/http-apis/${apiId}`, { method: 'DELETE' });
    }
    for (const apiId of createdRestApiIds) {
      await app.request(`/api/apigateway/rest-apis/${apiId}`, { method: 'DELETE' });
    }
    await getLambdaClient()
      .send(new DeleteFunctionCommand({ FunctionName: functionName }))
      .catch(() => undefined);
    await getIamClient().send(new DeleteRoleCommand({ RoleName: roleName }));
  });

  describe('HTTP APIs', () => {
    let apiId = '';
    const apiPath = () => `/api/apigateway/http-apis/${apiId}`;

    beforeAll(async () => {
      const response = await sendJson('/api/apigateway/http-apis', 'POST', {
        name: uniqueName(NAME_PREFIX),
        ipAddressType: 'ipv4',
        integrations: [{ key: 'fn', type: 'lambda', functionArn, grantPermission: true }],
        routes: [{ method: 'GET', path: '/hello', integrationKey: 'fn' }],
        stages: [{ name: '$default', autoDeploy: true }],
      });
      const { api } = await readJson<{ api: { id: string } }>(response, 201);
      apiId = api.id;
      createdHttpApiIds.push(apiId);
    });

    it('should list the new API as an HTTP API', async () => {
      const { apis } = await readJson<{ apis: ApiSummary[] }>(
        await app.request('/api/apigateway/apis'),
        200,
      );

      expect(apis.find((api) => api.id === apiId)).toMatchObject({
        protocol: 'HTTP',
        endpointType: 'REGIONAL',
      });
    });

    it('should create the route and the Lambda integration of the wizard', async () => {
      const { routes } = await readJson<{ routes: HttpRoute[] }>(
        await app.request(`${apiPath()}/routes`),
        200,
      );
      const { integrations } = await readJson<{ integrations: HttpIntegration[] }>(
        await app.request(`${apiPath()}/integrations`),
        200,
      );

      expect(integrations).toHaveLength(1);
      expect(integrations[0]).toMatchObject({ kind: 'lambda', functionName, uri: functionArn });
      expect(routes).toEqual([
        expect.objectContaining({
          method: 'GET',
          path: '/hello',
          integrationId: integrations[0]?.id,
        }),
      ]);
    });

    it('should answer a real call to the Lambda route through the $default invoke URL', async () => {
      // Arrange
      const { stages } = await readJson<{ stages: HttpStage[] }>(
        await app.request(`${apiPath()}/stages`),
        200,
      );
      const defaultStage = stages.find((stage) => stage.name === '$default');

      // Act
      const response = await invokeDeployedApi(`${defaultStage?.invokeUrl}/hello`);

      // Assert
      expect(defaultStage).toMatchObject({ autoDeploy: true });
      expect(defaultStage?.invokeUrl).toBe(`${config.emulatorEndpoint}/_aws/execute-api/${apiId}`);
      expect(response.status, response.body).toBe(200);
      expect(JSON.parse(response.body)).toEqual({ hello: 'from lambda', path: '/hello' });
    });

    it('should create, deploy and delete a named stage', async () => {
      const created = await readJson<{ stage: HttpStage }>(
        await sendJson(`${apiPath()}/stages`, 'POST', { name: 'dev', autoDeploy: false }),
        201,
      );
      expect(created.stage).toMatchObject({ name: 'dev', autoDeploy: false });
      expect(created.stage.invokeUrl).toMatch(new RegExp(`/${apiId}/dev$`));

      const deployed = await sendJson(`${apiPath()}/stages/dev/deployments`, 'POST', {});
      const { deployment } = await readJson<{ deployment: { deploymentId: string } }>(
        deployed,
        201,
      );
      const devResponse = await invokeDeployedApi(`${created.stage.invokeUrl}/hello`);
      expect(deployment.deploymentId).not.toBe('');
      expect(devResponse.status, devResponse.body).toBe(200);

      const deleted = await app.request(`${apiPath()}/stages/dev`, { method: 'DELETE' });
      expect(deleted.status).toBe(204);
      const { stages } = await readJson<{ stages: HttpStage[] }>(
        await app.request(`${apiPath()}/stages`),
        200,
      );
      expect(stages.map((stage) => stage.name)).toEqual(['$default']);
    });

    it('should detach the integration of a route', async () => {
      // Arrange
      const { routes } = await readJson<{ routes: HttpRoute[] }>(
        await app.request(`${apiPath()}/routes`),
        200,
      );
      const helloRoute = routes.find((route) => route.path === '/hello');

      // Act
      const response = await sendJson(`${apiPath()}/routes/${helloRoute?.id}`, 'PATCH', {
        integrationId: null,
      });

      // Assert
      const { route } = await readJson<{ route: HttpRoute }>(response, 200);
      expect(route).toMatchObject({ routeKey: 'GET /hello', integrationId: null });
    });

    it('should add, change and remove tags of the API', async () => {
      // Arrange
      await expectTagsSaved(`${apiPath()}/tags`, { env: 'dev', team: 'core' });

      // Act
      await expectTagsSaved(`${apiPath()}/tags`, { env: 'prod', owner: '' });

      // Assert
      const missing = await app.request('/api/apigateway/http-apis/lcmissing1/tags');
      expect(missing.status).toBe(404);
    });
  });

  describe('HTTP API CORS, reimport and stage settings', () => {
    const origin = 'https://app.example.com';
    let apiId = '';
    const apiPath = (id = apiId) => `/api/apigateway/http-apis/${id}`;
    const stagePath = () => `${apiPath()}/stages/$default`;

    /** GET /hello answers through the Lambda function; POST /orders has no integration. */
    async function createApi(): Promise<string> {
      const response = await sendJson('/api/apigateway/http-apis', 'POST', {
        name: uniqueName(NAME_PREFIX),
        ipAddressType: 'ipv4',
        integrations: [{ key: 'fn', type: 'lambda', functionArn, grantPermission: true }],
        routes: [
          { method: 'GET', path: '/hello', integrationKey: 'fn' },
          { method: 'POST', path: '/orders', integrationKey: null },
        ],
        stages: [{ name: '$default', autoDeploy: true }],
      });
      const { api } = await readJson<{ api: { id: string } }>(response, 201);
      createdHttpApiIds.push(api.id);
      return api.id;
    }

    async function readStage(): Promise<HttpStage> {
      return (await readJson<{ stage: HttpStage }>(await app.request(stagePath()), 200)).stage;
    }

    async function putSettings(
      kind: 'default-route-settings' | 'route-settings',
      body: object,
    ): Promise<void> {
      await readJson(await sendJson(`${stagePath()}/${kind}`, 'PUT', body), 200);
    }

    /** Default throttling 4000/8000, GET /hello throttled 3000/6000, POST /orders with metrics. */
    async function seedSettings(): Promise<void> {
      await putSettings('default-route-settings', {
        throttling: { burstLimit: 4000, rateLimit: 8000 },
      });
      await putSettings('route-settings', {
        routeKey: 'GET /hello',
        throttling: { burstLimit: 3000, rateLimit: 6000 },
      });
      await putSettings('route-settings', {
        routeKey: 'POST /orders',
        detailedMetricsEnabled: true,
      });
    }

    beforeAll(async () => {
      apiId = await createApi();
    });

    it('should save CORS, add its headers to answers for that origin, then clear it', async () => {
      // Arrange
      const cors = {
        allowOrigins: [origin],
        allowHeaders: ['content-type'],
        allowMethods: ['GET', 'POST'],
        exposeHeaders: ['x-request-id'],
        maxAge: 300,
        allowCredentials: true,
      };

      // Act
      const saved = await readJson<{ api: HttpApiDetail }>(
        await sendJson(`${apiPath()}/cors`, 'PUT', cors),
        200,
      );
      const answer = await invokeDeployedApi(`${saved.api.apiEndpoint}/hello`, { Origin: origin });
      const cleared = await app.request(`${apiPath()}/cors`, { method: 'DELETE' });
      const { api } = await readJson<{ api: HttpApiDetail }>(await app.request(apiPath()), 200);

      // Assert
      expect(saved.api.cors).toEqual(cors);
      expect(answer.status, answer.body).toBe(200);
      expect(answer.headers['access-control-allow-origin']).toBe(origin);
      expect(answer.headers['access-control-allow-credentials']).toBe('true');
      expect(cleared.status).toBe(204);
      expect(api.cors).toBeNull();
    });

    it('should refuse credentials when every origin is allowed', async () => {
      const response = await sendJson(`${apiPath()}/cors`, 'PUT', {
        allowOrigins: ['*'],
        allowHeaders: [],
        allowMethods: [],
        exposeHeaders: [],
        maxAge: 0,
        allowCredentials: true,
      });

      expect(response.status).toBe(400);
    });

    describe('stage settings', () => {
      // Each test starts from a stage without any route settings
      beforeEach(async () => {
        for (const { routeKey } of (await readStage()).routeSettings) {
          const settingsPath = `${stagePath()}/route-settings/${encodeURIComponent(routeKey)}`;
          expect((await app.request(settingsPath, { method: 'DELETE' })).status).toBe(204);
        }
        await putSettings('default-route-settings', {
          throttling: null,
          detailedMetricsEnabled: false,
        });
      });

      it('should keep the route settings when the default settings change, and back', async () => {
        // Act
        await putSettings('default-route-settings', {
          throttling: { burstLimit: 4000, rateLimit: 8000 },
        });
        await putSettings('route-settings', {
          routeKey: 'GET /hello',
          throttling: { burstLimit: 3000, rateLimit: 6000 },
        });
        await putSettings('default-route-settings', { detailedMetricsEnabled: true });
        await putSettings('route-settings', {
          routeKey: 'GET /hello',
          detailedMetricsEnabled: true,
        });
        await putSettings('route-settings', {
          routeKey: 'POST /orders',
          detailedMetricsEnabled: true,
        });
        const stage = await readStage();

        // Assert
        expect(stage.defaultRouteSettings).toEqual({
          throttlingBurstLimit: 4000,
          throttlingRateLimit: 8000,
          detailedMetricsEnabled: true,
        });
        expect(stage.routeSettings).toEqual([
          {
            routeKey: 'GET /hello',
            throttlingBurstLimit: 3000,
            throttlingRateLimit: 6000,
            detailedMetricsEnabled: true,
          },
          {
            routeKey: 'POST /orders',
            throttlingBurstLimit: null,
            throttlingRateLimit: null,
            detailedMetricsEnabled: true,
          },
        ]);
      });

      it('should keep the route settings when auto-deploy is saved', async () => {
        // Arrange
        await seedSettings();

        // Act
        const response = await sendJson(stagePath(), 'PATCH', { autoDeploy: true });
        const stage = await readStage();

        // Assert
        expect(response.status).toBe(204);
        expect(stage.defaultRouteSettings.throttlingBurstLimit).toBe(4000);
        expect(stage.routeSettings).toHaveLength(2);
      });

      it('should delete the settings of one route and answer 404 for a route without any', async () => {
        // Arrange
        await seedSettings();
        const settingsPath = `${stagePath()}/route-settings/${encodeURIComponent('GET /hello')}`;

        // Act
        const deleted = await app.request(settingsPath, { method: 'DELETE' });
        const again = await app.request(settingsPath, { method: 'DELETE' });
        const stage = await readStage();

        // Assert
        expect(deleted.status).toBe(204);
        expect(again.status).toBe(404);
        expect(stage.routeSettings.map((entry) => entry.routeKey)).toEqual(['POST /orders']);
      });
    });

    it('should answer the account throttling limits', async () => {
      const { account } = await readJson<{ account: AccountSettings }>(
        await app.request('/api/apigateway/account'),
        200,
      );

      expect(account.throttling).toEqual({ burstLimit: 5000, rateLimit: 10000 });
    });

    it('should refuse a YAML definition and a definition with warnings on fail', async () => {
      // Arrange
      const withWarning = JSON.stringify({
        openapi: '3.0.1',
        info: { title: 'lc-apigw-warning', version: '1.0' },
        paths: { '/plain': { post: { responses: { 200: { description: 'OK' } } } } },
      });

      // Act
      const yaml = await sendJson(`${apiPath()}/definition`, 'PUT', {
        body: 'openapi: 3.0.1\ninfo:\n  title: yaml\n  version: "1"\npaths: {}\n',
        failOnWarnings: false,
      });
      const failed = await sendJson(`${apiPath()}/definition`, 'PUT', {
        body: withWarning,
        failOnWarnings: true,
      });

      // Assert
      expect(yaml.status).toBe(400);
      expect(failed.status).toBe(400);
    });

    it('should replace the routes from a JSON definition and keep the stages', async () => {
      // Arrange: an API of its own, because reimport replaces every route
      const reimportedId = await createApi();
      const title = uniqueName(NAME_PREFIX);
      const definition = JSON.stringify({
        openapi: '3.0.1',
        info: { title, version: '1.0' },
        paths: {
          '/imported': { get: { responses: { 200: { description: 'OK' } } } },
        },
      });

      // Act
      const response = await sendJson(`${apiPath(reimportedId)}/definition`, 'PUT', {
        body: definition,
        failOnWarnings: false,
      });
      const result = await readJson<{ api: HttpApiDetail; warnings: string[] }>(response, 200);
      const { routes } = await readJson<{ routes: HttpRoute[] }>(
        await app.request(`${apiPath(reimportedId)}/routes`),
        200,
      );
      const { stages } = await readJson<{ stages: HttpStage[] }>(
        await app.request(`${apiPath(reimportedId)}/stages`),
        200,
      );

      // Assert
      expect(result.api).toMatchObject({ id: reimportedId, name: title });
      expect(result.warnings.join(' ')).toContain('GET /imported');
      expect(routes.map((route) => route.routeKey)).toEqual(['GET /imported']);
      expect(stages.map((stage) => stage.name)).toEqual(['$default']);
    });
  });

  describe('REST APIs', () => {
    let restApiId = '';
    let petsResourceId = '';
    const apiPath = () => `/api/apigateway/rest-apis/${restApiId}`;

    beforeAll(async () => {
      const response = await sendJson('/api/apigateway/rest-apis', 'POST', {
        name: uniqueName(NAME_PREFIX),
        description: 'Live test',
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      });
      const { restApi } = await readJson<{ restApi: { id: string } }>(response, 201);
      restApiId = restApi.id;
      createdRestApiIds.push(restApiId);
    });

    it('should start with the root resource and add a child resource', async () => {
      const before = await readJson<{ resources: RestResource[] }>(
        await app.request(`${apiPath()}/resources`),
        200,
      );
      const root = before.resources.find((resource) => resource.path === '/');
      expect(before.resources).toHaveLength(1);

      const created = await readJson<{ resource: RestResource }>(
        await sendJson(`${apiPath()}/resources`, 'POST', { parentId: root?.id, pathPart: 'pets' }),
        201,
      );
      petsResourceId = created.resource.id;
      expect(created.resource).toMatchObject({ path: '/pets', parentId: root?.id });
    });

    it('should create a Lambda proxy method that answers the Test tab call', async () => {
      // Arrange
      const methodsPath = `${apiPath()}/resources/${petsResourceId}/methods`;
      const created = await sendJson(methodsPath, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'lambda', functionArn, proxy: true, grantPermission: true },
      });
      const { method } = await readJson<{ method: RestMethodDetail }>(created, 201);

      // Act
      const tested = await sendJson(`${methodsPath}/GET/test`, 'POST', {
        pathWithQueryString: '/pets',
      });

      // Assert
      expect(method.integration).toMatchObject({ kind: 'lambda', proxy: true, functionArn });
      const { result } = await readJson<{ result: TestInvokeResult }>(tested, 200);
      expect(result.status, result.log).toBe(200);
      expect(JSON.parse(result.body)).toMatchObject({ hello: 'from lambda' });
    });

    it('should deploy to a stage that answers a real call', async () => {
      // Arrange
      const deployed = await sendJson(`${apiPath()}/deployments`, 'POST', {
        stageName: 'test',
        description: 'Live test deployment',
      });
      await readJson<{ deployment: { deploymentId: string } }>(deployed, 201);
      const { stages } = await readJson<{ stages: RestStage[] }>(
        await app.request(`${apiPath()}/stages`),
        200,
      );

      // Act
      const response = await invokeDeployedApi(`${stages[0]?.invokeUrl}/pets`);

      // Assert
      expect(stages).toEqual([expect.objectContaining({ name: 'test' })]);
      expect(stages[0]?.invokeUrl).toBe(
        `${config.emulatorEndpoint}/_aws/execute-api/${restApiId}/test`,
      );
      expect(response.status, response.body).toBe(200);
      expect(JSON.parse(response.body)).toEqual({ hello: 'from lambda', path: '/pets' });
    });

    it('should create a mock method and delete it again', async () => {
      // Arrange
      const resources = await readJson<{ resources: RestResource[] }>(
        await app.request(`${apiPath()}/resources`),
        200,
      );
      const root = resources.resources.find((resource) => resource.path === '/');
      const created = await readJson<{ resource: RestResource }>(
        await sendJson(`${apiPath()}/resources`, 'POST', {
          parentId: root?.id,
          pathPart: 'status',
        }),
        201,
      );
      const methodsPath = `${apiPath()}/resources/${created.resource.id}/methods`;
      await readJson<{ method: RestMethodDetail }>(
        await sendJson(methodsPath, 'POST', { httpMethod: 'GET', integration: { type: 'mock' } }),
        201,
      );
      const tested = await readJson<{ result: TestInvokeResult }>(
        await sendJson(`${methodsPath}/GET/test`, 'POST', {}),
        200,
      );

      // Act
      const deleted = await app.request(`${methodsPath}/GET`, { method: 'DELETE' });

      // Assert
      expect(tested.result.status).toBe(200);
      expect(deleted.status).toBe(204);
      const after = await app.request(`${methodsPath}/GET`);
      expect(after.status).toBe(404);
    });

    it('should add, change and remove tags of the API', async () => {
      // Arrange
      await expectTagsSaved(`${apiPath()}/tags`, { env: 'dev', team: 'core' });

      // Act
      await expectTagsSaved(`${apiPath()}/tags`, { team: 'platform' });

      // Assert
      const missing = await app.request('/api/apigateway/rest-apis/lcmissing1/tags');
      expect(missing.status).toBe(404);
    });
  });
});
