import {
  CreateAuthorizerCommand as CreateRestAuthorizerCommand,
  CreateRestApiCommand,
  DeleteRestApiCommand,
  GetMethodCommand,
  GetResourcesCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
  UpdateMethodCommand,
} from '@aws-sdk/client-api-gateway';
import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  app,
  expectStatus,
  LIVE_NAME_PREFIX,
  readJson,
  restSdkClient,
  sendJson,
} from './apigateway-live-helpers.js';
import type { RestMethodDetail } from './rest-apis/rest-api-mappers.js';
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
