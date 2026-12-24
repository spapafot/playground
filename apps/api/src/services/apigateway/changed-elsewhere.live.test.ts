import {
  CreateAuthorizerCommand as CreateRestAuthorizerCommand,
  CreateDeploymentCommand,
  CreateRestApiCommand,
  CreateUsagePlanCommand,
  DeleteMethodCommand,
  DeleteRestApiCommand,
  DeleteUsagePlanCommand,
  GetAuthorizerCommand as GetRestAuthorizerCommand,
  GetMethodCommand,
  GetResourcesCommand,
  type PatchOperation,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
  UpdateAuthorizerCommand as UpdateRestAuthorizerCommand,
  UpdateMethodCommand,
  UpdateStageCommand,
  UpdateUsagePlanCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateApiCommand,
  CreateAuthorizerCommand as CreateHttpAuthorizerCommand,
  DeleteApiCommand,
  GetAuthorizerCommand as GetHttpAuthorizerCommand,
  UpdateAuthorizerCommand as UpdateHttpAuthorizerCommand,
} from '@aws-sdk/client-apigatewayv2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  app,
  expectStatus,
  httpSdkClient,
  LIVE_NAME_PREFIX,
  readJson,
  restSdkClient,
  sendJson,
} from './apigateway-live-helpers.js';
import type { RestMethodDetail } from './rest-apis/rest-api-mappers.js';
import type { RestStageDetail } from './rest-stages/rest-stage-mappers.js';
import type { UsagePlan } from './usage-plans/usage-plans-service.js';
import type { CorsSettings } from './rest-cors/rest-cors-service.js';

const API = '/api/apigateway';
const AUTHORIZER_URI =
  'arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/arn:aws:lambda:us-east-1:000000000000:function:check/invocations';

/** Each test opens a form, changes the same setting with the SDK, and then saves the form. */
describeLive('saves of a setting that changed elsewhere, against the emulator', () => {
  const cleanups: (() => unknown)[] = [];

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  /** A REST API with a GET method on its root resource. */
  async function createRestMethod() {
    const client = restSdkClient();
    const { id: restApiId = '' } = await client.send(
      new CreateRestApiCommand({ name: uniqueName(LIVE_NAME_PREFIX) }),
    );
    cleanups.push(() => client.send(new DeleteRestApiCommand({ restApiId })));
    const { items = [] } = await client.send(new GetResourcesCommand({ restApiId }));
    const method = { restApiId, resourceId: items[0]?.id, httpMethod: 'GET' };
    await client.send(new PutMethodCommand({ ...method, authorizationType: 'NONE' }));
    return method;
  }

  it('should keep * as the allowed methods of a resource and add the origin to all of them', async () => {
    // Arrange
    const client = restSdkClient();
    const method = await createRestMethod();
    const options = { ...method, httpMethod: 'OPTIONS' };
    const allow = (name: string) => `method.response.header.Access-Control-Allow-${name}`;
    await client.send(new PutMethodCommand({ ...options, authorizationType: 'NONE' }));
    for (const key of [method, options]) {
      await client.send(
        new PutIntegrationCommand({
          ...key,
          type: 'MOCK',
          requestTemplates: { 'application/json': '{"statusCode": 200}' },
        }),
      );
      await client.send(
        new PutMethodResponseCommand({
          ...key,
          statusCode: '200',
          responseParameters: { [allow('Origin')]: false, [allow('Methods')]: false },
        }),
      );
      await client.send(
        new PutIntegrationResponseCommand({
          ...key,
          statusCode: '200',
          responseParameters: {
            [allow('Origin')]: "'https://a.example.com'",
            [allow('Methods')]: "'*'",
          },
        }),
      );
    }
    const url = `${API}/rest-apis/${method.restApiId}/resources/${method.resourceId}/cors`;
    const readMappings = async (key: typeof method) =>
      (await client.send(new GetMethodCommand(key))).methodIntegration?.integrationResponses?.[
        '200'
      ]?.responseParameters;
    const { cors: loaded } = await readJson<{ cors: CorsSettings }>(await app.request(url), 200);
    const save = (methods: string[]) =>
      sendJson(url, 'POST', {
        ...loaded,
        gatewayResponses: [],
        methods,
        allowHeaders: 'Content-Type',
        allowOrigin: 'https://b.example.com',
        loaded,
      });

    // Act
    // The form showed a POST method that is gone by now
    await expectStatus(await save(['GET', 'POST']), 409);
    await expectStatus(await save(['GET']), 200);

    // Assert
    expect(loaded.methods).toEqual(['*']);
    expect(await readMappings(options)).toMatchObject({
      [allow('Origin')]: "'https://b.example.com'",
      [allow('Methods')]: "'*'",
    });
    expect(await readMappings(method)).toMatchObject({
      [allow('Origin')]: "'https://b.example.com'",
    });
  });

  it('should turn throttling, access logging and a canary on again only the second time', async () => {
    // Arrange
    const client = restSdkClient();
    const method = await createRestMethod();
    await client.send(new PutIntegrationCommand({ ...method, type: 'MOCK' }));
    const stage = { restApiId: method.restApiId, stageName: 'live' };
    await client.send(new CreateDeploymentCommand(stage));
    const patchStage = (...patchOperations: PatchOperation[]) =>
      client.send(new UpdateStageCommand({ ...stage, patchOperations }));
    const url = `${API}/rest-apis/${stage.restApiId}/stages/live`;
    const read = async () =>
      (await readJson<{ stage: RestStageDetail }>(await app.request(url), 200)).stage;
    const accessLog = {
      destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:lc-apigw-access',
      format: '$context.requestId',
    };
    await patchStage(
      { op: 'replace', path: '/*/*/throttling/rateLimit', value: '20' },
      { op: 'replace', path: '/*/*/throttling/burstLimit', value: '10' },
      { op: 'replace', path: '/accessLogSettings/destinationArn', value: accessLog.destinationArn },
      { op: 'replace', path: '/accessLogSettings/format', value: accessLog.format },
      { op: 'replace', path: '/canarySettings/percentTraffic', value: '10' },
    );
    const opened = await read();
    await patchStage(
      { op: 'replace', path: '/*/*/throttling/rateLimit', value: '-1' },
      { op: 'replace', path: '/*/*/throttling/burstLimit', value: '-1' },
      { op: 'remove', path: '/accessLogSettings' },
      { op: 'remove', path: '/canarySettings' },
    );
    const settings = (changes: object) => sendJson(`${url}/settings`, 'PUT', changes);
    const wasOn = { throttling: true, accessLog: true };
    const isOff = { throttling: false, accessLog: false };
    const canary = { percentTraffic: 30, stageVariableOverrides: {}, useStageCache: false };

    // Act
    await expectStatus(await settings({ throttling: { burstLimit: 15 }, loaded: wasOn }), 409);
    await expectStatus(
      await settings({ accessLog: { format: '$context.requestId ok' }, loaded: wasOn }),
      409,
    );
    await expectStatus(await sendJson(`${url}/canary`, 'PUT', { percentTraffic: 30 }), 409);
    const refused = await read();
    await expectStatus(
      await settings({
        throttling: { rateLimit: 20, burstLimit: 15 },
        accessLog: { ...accessLog, format: '$context.requestId ok' },
        loaded: isOff,
      }),
      200,
    );
    await expectStatus(await sendJson(`${url}/canary`, 'POST', canary), 201);

    // Assert
    expect(opened).toMatchObject({ throttling: { enabled: true }, accessLog });
    expect(refused).toMatchObject({
      throttling: { enabled: false },
      accessLog: null,
      canary: null,
    });
    expect(await read()).toMatchObject({
      throttling: { enabled: true, rateLimit: 20, burstLimit: 15 },
      accessLog: { ...accessLog, format: '$context.requestId ok' },
      canary: { percentTraffic: 30 },
    });
  });

  it('should set the limits of a usage plan that lost them only the second time', async () => {
    // Arrange
    const client = restSdkClient();
    const { id: usagePlanId = '' } = await client.send(
      new CreateUsagePlanCommand({
        name: uniqueName(LIVE_NAME_PREFIX),
        throttle: { rateLimit: 5, burstLimit: 3 },
        quota: { limit: 100, period: 'MONTH', offset: 15 },
      }),
    );
    cleanups.push(() => client.send(new DeleteUsagePlanCommand({ usagePlanId })));
    const save = async (changes: object, status: number) =>
      readJson<{ usagePlan: UsagePlan }>(
        await sendJson(`${API}/usage-plans/${usagePlanId}`, 'PUT', changes),
        status,
      );

    // Act
    // A day has no offset, so the stored one of 15 days goes away
    const daily = await save({ quota: { period: 'DAY' }, loaded: { quota: true } }, 200);
    await client.send(
      new UpdateUsagePlanCommand({
        usagePlanId,
        patchOperations: [
          { op: 'remove', path: '/throttle' },
          { op: 'remove', path: '/quota' },
        ],
      }),
    );
    await save({ throttle: { burstLimit: 4 }, loaded: { throttle: true } }, 409);
    await save({ quota: { limit: 200 }, loaded: { quota: true } }, 409);
    const { usagePlan } = await save(
      {
        throttle: { rateLimit: 5, burstLimit: 4 },
        quota: { limit: 200, period: 'DAY' },
        loaded: { throttle: false, quota: false },
      },
      200,
    );

    // Assert
    expect(daily.usagePlan.quota).toMatchObject({ limit: 100, period: 'DAY' });
    expect(usagePlan).toMatchObject({
      throttle: { rateLimit: 5, burstLimit: 4 },
      quota: { limit: 200, period: 'DAY' },
    });
  });

  it('should not undo a change of the identity sources of an authorizer', async () => {
    // Arrange
    const rest = restSdkClient();
    const http = httpSdkClient();
    const { restApiId } = await createRestMethod();
    const restAuthorizer = await rest.send(
      new CreateRestAuthorizerCommand({
        restApiId,
        name: 'check',
        type: 'REQUEST',
        authorizerUri: AUTHORIZER_URI,
        identitySource: 'method.request.header.A',
        authorizerResultTtlInSeconds: 0,
      }),
    );
    /** An API with a Lambda authorizer that reads the header A. */
    const createAuthorizer = async (ProtocolType: 'HTTP' | 'WEBSOCKET', header: string) => {
      const { ApiId } = await http.send(
        new CreateApiCommand({
          Name: uniqueName(LIVE_NAME_PREFIX),
          ProtocolType,
          ...(ProtocolType === 'WEBSOCKET' && {
            RouteSelectionExpression: '$request.body.action',
          }),
        }),
      );
      cleanups.push(() => http.send(new DeleteApiCommand({ ApiId })));
      const { AuthorizerId } = await http.send(
        new CreateHttpAuthorizerCommand({
          ApiId,
          Name: 'check',
          AuthorizerType: 'REQUEST',
          AuthorizerUri: AUTHORIZER_URI,
          IdentitySource: [`${header}.A`],
          ...(ProtocolType === 'HTTP' && { AuthorizerPayloadFormatVersion: '2.0' }),
        }),
      );
      return { ApiId, AuthorizerId };
    };
    const httpKey = await createAuthorizer('HTTP', '$request.header');
    const webSocketKey = await createAuthorizer('WEBSOCKET', 'route.request.header');
    const urls = {
      rest: `${API}/rest-apis/${restApiId}/authorizers/${restAuthorizer.id}`,
      http: `${API}/http-apis/${httpKey.ApiId}/authorizers/${httpKey.AuthorizerId}`,
      webSocket: `${API}/websocket-apis/${webSocketKey.ApiId}/authorizers/${webSocketKey.AuthorizerId}`,
    };
    /** The form with one more source, opened when the sources were `loaded`. */
    const save = (url: string, header: string, loaded: string[]) => {
      const identitySources = [`${header}.A`, `${header}.Mine`];
      return sendJson(
        url,
        'PUT',
        url === urls.rest
          ? {
              identitySource: identitySources.join(', '),
              loaded: { identitySource: loaded.join(', ') || null },
            }
          : { identitySources, loaded: { identitySources: loaded } },
      );
    };

    // Act
    await rest.send(
      new UpdateRestAuthorizerCommand({
        restApiId,
        authorizerId: restAuthorizer.id,
        patchOperations: [{ op: 'replace', path: '/identitySource', value: '' }],
      }),
    );
    await http.send(new UpdateHttpAuthorizerCommand({ ...httpKey, IdentitySource: [] }));
    const webSocketSources = ['route.request.header.A', 'route.request.header.Added'];
    await http.send(
      new UpdateHttpAuthorizerCommand({ ...webSocketKey, IdentitySource: webSocketSources }),
    );
    const refused = [
      await save(urls.rest, 'method.request.header', ['method.request.header.A']),
      await save(urls.http, '$request.header', ['$request.header.A']),
      await save(urls.webSocket, 'route.request.header', ['route.request.header.A']),
      await sendJson(urls.rest, 'PUT', { resultTtlInSeconds: 60 }),
      await sendJson(urls.http, 'PUT', { resultTtlInSeconds: 60 }),
    ];
    const read = async () => ({
      rest: (
        await rest.send(
          new GetRestAuthorizerCommand({ restApiId, authorizerId: restAuthorizer.id }),
        )
      ).identitySource,
      http: (await http.send(new GetHttpAuthorizerCommand(httpKey))).IdentitySource,
      webSocket: (await http.send(new GetHttpAuthorizerCommand(webSocketKey))).IdentitySource,
    });
    const kept = await read();
    await expectStatus(await save(urls.rest, 'method.request.header', []), 200);
    await expectStatus(await save(urls.http, '$request.header', []), 200);
    await expectStatus(await save(urls.webSocket, 'route.request.header', webSocketSources), 200);

    // Assert
    expect(refused.map(({ status }) => status)).toEqual([409, 409, 409, 409, 409]);
    expect(kept).toEqual({ rest: undefined, http: [], webSocket: webSocketSources });
    expect(await read()).toEqual({
      rest: 'method.request.header.A, method.request.header.Mine',
      http: ['$request.header.A', '$request.header.Mine'],
      webSocket: ['route.request.header.A', 'route.request.header.Mine'],
    });
  });

  it('should say what was deleted since a form was opened', async () => {
    // Arrange
    const client = restSdkClient();
    const method = await createRestMethod();
    const { ApiId } = await httpSdkClient().send(
      new CreateApiCommand({ Name: uniqueName(LIVE_NAME_PREFIX), ProtocolType: 'HTTP' }),
    );
    await client.send(new DeleteMethodCommand(method));
    await httpSdkClient().send(new DeleteApiCommand({ ApiId }));
    const methodUrl = `${API}/rest-apis/${method.restApiId}/resources/${method.resourceId}/methods/GET`;

    // Act
    const responses = [
      await sendJson(`${methodUrl}/method-request`, 'PUT', { apiKeyRequired: true }),
      await app.request(`${API}/http-apis/${ApiId}`),
    ];

    // Assert
    expect(await Promise.all(responses.map((response) => response.json()))).toEqual([
      { error: expect.objectContaining({ message: expect.stringContaining('The method does') }) },
      { error: expect.objectContaining({ message: expect.stringContaining('The API does') }) },
    ]);
  });

  it('should not put back the authorizer of a REST method that was switched elsewhere', async () => {
    // Arrange
    const client = restSdkClient();
    const method = await createRestMethod();
    const { restApiId, resourceId } = method;
    const createAuthorizer = async (name: string) => {
      const { id = '' } = await client.send(
        new CreateRestAuthorizerCommand({
          restApiId,
          name,
          type: 'TOKEN',
          authorizerUri: AUTHORIZER_URI,
          identitySource: 'method.request.header.Authorization',
        }),
      );
      return id;
    };
    const [opened, elsewhere] = [
      await createAuthorizer('opened'),
      await createAuthorizer('elsewhere'),
    ];
    const switchTo = (authorizerId: string) =>
      client.send(
        new UpdateMethodCommand({
          ...method,
          patchOperations: [
            { op: 'replace', path: '/authorizationType', value: 'CUSTOM' },
            { op: 'replace', path: '/authorizerId', value: authorizerId },
          ],
        }),
      );
    await switchTo(opened);
    const url = `${API}/rest-apis/${restApiId}/resources/${resourceId}/methods/GET`;
    const read = async () =>
      (await readJson<{ method: RestMethodDetail }>(await app.request(url), 200)).method;
    const save = ({ authorizationType, authorizerId, authorizationScopes }: RestMethodDetail) =>
      sendJson(`${url}/method-request`, 'PUT', {
        authorization: {
          authorizationType: 'AWS_IAM',
          authorizerId: null,
          authorizationScopes: [],
        },
        loaded: { authorizationType, authorizerId, authorizationScopes },
      });
    const openedWith = await read();
    await switchTo(elsewhere);

    // Act
    await expectStatus(await save(openedWith), 409);
    const refused = await client.send(new GetMethodCommand(method));
    await expectStatus(await save(await read()), 200);

    // Assert
    expect(refused).toMatchObject({ authorizationType: 'CUSTOM', authorizerId: elsewhere });
    expect(await read()).toMatchObject({ authorizationType: 'AWS_IAM', authorizerId: null });
  });
});
