import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  type CognitoLogin,
  createCognitoLogin,
  createTestFunction,
  expectStatus,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  readLogMessages,
  removeLogGroup,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { HttpRoute, HttpStage } from '../http-apis/http-api-mappers.js';
import type { HttpAuthorizer } from './http-authorizers-service.js';

const BACKEND_SOURCE = `export const handler = async () => ({ statusCode: 200, body: 'hello' });\n`;
/** Payload 2.0 simple response: allows the call when the Authorization header says "allow". */
const AUTHORIZER_SOURCE = `export const handler = async (event) => ({
  isAuthorized: event.headers?.authorization === 'allow',
});
`;
const ACCESS_LOG_FORMAT = '{"requestId":"$context.requestId","status":"$context.status"}';

describeLive('HTTP API authorization and logging against the emulator', () => {
  let apiId = '';
  let endpoint = '';
  let backendArn = '';
  let authorizerArn = '';
  let login: CognitoLogin | null = null;
  const cleanups: (() => Promise<void>)[] = [];
  const apiPath = () => `/api/apigateway/http-apis/${apiId}`;
  const logGroupName = uniqueName(LIVE_NAME_PREFIX);

  async function routeId(routeKey: string): Promise<string> {
    const { routes } = await readJson<{ routes: HttpRoute[] }>(
      await app.request(`${apiPath()}/routes`),
      200,
    );
    return routes.find((route) => route.routeKey === routeKey)?.id ?? '';
  }

  async function attach(routeKey: string, body: object): Promise<HttpRoute> {
    const path = `${apiPath()}/routes/${await routeId(routeKey)}/authorization`;
    return (await readJson<{ route: HttpRoute }>(await sendJson(path, 'PUT', body), 200)).route;
  }

  async function createAuthorizer(body: object): Promise<HttpAuthorizer> {
    const response = await sendJson(`${apiPath()}/authorizers`, 'POST', body);
    return (await readJson<{ authorizer: HttpAuthorizer }>(response, 201)).authorizer;
  }

  beforeAll(async () => {
    const backend = await createTestFunction(uniqueName(LIVE_NAME_PREFIX), BACKEND_SOURCE);
    const authorizer = await createTestFunction(uniqueName(LIVE_NAME_PREFIX), AUTHORIZER_SOURCE);
    cleanups.push(backend.remove, authorizer.remove);
    backendArn = backend.functionArn;
    authorizerArn = authorizer.functionArn;
    login = await createCognitoLogin(uniqueName(LIVE_NAME_PREFIX));
    cleanups.push(login.remove);
    const { api } = await readJson<{ api: { id: string } }>(
      await sendJson('/api/apigateway/http-apis', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        ipAddressType: 'ipv4',
        integrations: [
          { key: 'fn', type: 'lambda', functionArn: backendArn, grantPermission: true },
        ],
        routes: [
          { method: 'GET', path: '/lambda', integrationKey: 'fn' },
          { method: 'GET', path: '/jwt', integrationKey: 'fn' },
        ],
        stages: [{ name: '$default', autoDeploy: true }],
      }),
      201,
    );
    apiId = api.id;
    const { stage } = await readJson<{ stage: HttpStage }>(
      await app.request(`${apiPath()}/stages/$default`),
      200,
    );
    endpoint = stage.invokeUrl ?? '';
  });

  afterAll(async () => {
    if (apiId) await app.request(apiPath(), { method: 'DELETE' });
    await removeLogGroup(logGroupName);
    for (const cleanup of cleanups) await cleanup();
  });

  it('should refuse calls that the Lambda authorizer does not allow', async () => {
    // Arrange
    const authorizer = await createAuthorizer({
      type: 'REQUEST',
      name: 'allow-header',
      functionArn: authorizerArn,
      grantPermission: true,
      payloadFormatVersion: '2.0',
      simpleResponses: true,
      identitySources: ['$request.header.Authorization'],
      resultTtlInSeconds: 0,
    });

    // Act
    const route = await attach('GET /lambda', {
      authorizationType: 'CUSTOM',
      authorizerId: authorizer.id,
      scopes: [],
    });
    const withoutHeader = await invokeDeployedApi(`${endpoint}/lambda`);
    const denied = await invokeDeployedApi(`${endpoint}/lambda`, {
      headers: { authorization: 'deny' },
    });
    const allowed = await invokeDeployedApi(`${endpoint}/lambda`, {
      headers: { authorization: 'allow' },
    });
    const deleteInUse = await app.request(`${apiPath()}/authorizers/${authorizer.id}`, {
      method: 'DELETE',
    });

    // Assert
    expect(route).toMatchObject({ authorizationType: 'CUSTOM', authorizerId: authorizer.id });
    expect(authorizer.functionArn).toBe(authorizerArn);
    expect(withoutHeader.status, withoutHeader.body).toBe(401);
    expect(denied.status, denied.body).toBe(403);
    expect(allowed.status, allowed.body).toBe(200);
    expect(deleteInUse.status, await deleteInUse.text()).toBe(409);
  });

  it('should check JWTs from a Cognito user pool, with scopes, until the route is open', async () => {
    // Arrange
    const authorizer = await createAuthorizer({
      type: 'JWT',
      name: 'cognito',
      identitySource: '$request.header.Authorization',
      issuer: login?.issuer,
      audiences: [login?.clientId],
    });
    const bearer = { authorization: `Bearer ${login?.accessToken ?? ''}` };
    await attach('GET /jwt', {
      authorizationType: 'JWT',
      authorizerId: authorizer.id,
      scopes: ['aws.cognito.signin.user.admin'],
    });
    const withoutToken = await invokeDeployedApi(`${endpoint}/jwt`);
    const withToken = await invokeDeployedApi(`${endpoint}/jwt`, { headers: bearer });
    await attach('GET /jwt', {
      authorizationType: 'JWT',
      authorizerId: authorizer.id,
      scopes: ['orders.write'],
    });
    const wrongScope = await invokeDeployedApi(`${endpoint}/jwt`, { headers: bearer });

    // Act
    const opened = await attach('GET /jwt', {
      authorizationType: 'NONE',
      authorizerId: authorizer.id,
      scopes: ['orders.write'],
    });
    const open = await invokeDeployedApi(`${endpoint}/jwt`);
    await expectStatus(
      await app.request(`${apiPath()}/authorizers/${authorizer.id}`, { method: 'DELETE' }),
      204,
    );

    // Assert
    expect(withoutToken.status, withoutToken.body).toBe(401);
    expect(withToken.status, withToken.body).toBe(200);
    expect(wrongScope.status, wrongScope.body).toBe(403);
    expect(opened).toMatchObject({
      authorizationType: 'NONE',
      authorizerId: null,
      authorizationScopes: [],
    });
    expect(open.status, open.body).toBe(200);
  });

  it('should write one access log line per request, then stop', async () => {
    // Arrange
    const destinationArn = `arn:aws:logs:us-east-1:000000000000:log-group:${logGroupName}`;
    await readJson(
      await sendJson('/api/cloudwatch/log-groups', 'POST', { name: logGroupName }),
      201,
    );

    // Act
    const { stage } = await readJson<{ stage: HttpStage }>(
      await sendJson(`${apiPath()}/stages/$default/access-log`, 'PUT', {
        destinationArn,
        format: ACCESS_LOG_FORMAT,
      }),
      200,
    );
    const call = await invokeDeployedApi(`${endpoint}/jwt`);
    const messages = await readLogMessages(logGroupName);
    const { stage: cleared } = await readJson<{ stage: HttpStage }>(
      await app.request(`${apiPath()}/stages/$default/access-log`, { method: 'DELETE' }),
      200,
    );

    // Assert
    expect(stage.accessLog).toEqual({ destinationArn, format: ACCESS_LOG_FORMAT });
    expect(messages.map((message) => JSON.parse(message) as unknown)).toContainEqual({
      requestId: expect.any(String) as string,
      status: String(call.status),
    });
    expect(cleared.accessLog).toBeNull();
  });
});
