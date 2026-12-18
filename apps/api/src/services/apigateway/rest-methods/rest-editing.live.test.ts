import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  createTestFunction,
  expectStatus,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { RestMethodDetail, RestResource, RestStage } from '../rest-apis/rest-api-mappers.js';
import type { RestAuthorizer } from '../rest-authorizers/rest-authorizers-service.js';
import type { RestModel } from '../rest-models/rest-models-service.js';

const STAGE_NAME = 'live';
const AUTHORIZER_SOURCE = `export const handler = async (event) => {
  const effect = { allow: 'Allow', deny: 'Deny' }[event.authorizationToken];
  if (!effect) throw new Error('Unauthorized');
  return {
    principalId: 'tester',
    policyDocument: {
      Version: '2012-10-17',
      Statement: [{ Action: 'execute-api:Invoke', Effect: effect, Resource: event.methodArn }],
    },
  };
};
`;
const OPEN_METHOD_REQUEST = {
  authorizationType: 'NONE',
  authorizerId: null,
  authorizationScopes: [],
  apiKeyRequired: false,
  requestValidator: 'PARAMETERS',
  operationName: '',
  requestParameters: { 'method.request.querystring.name': true },
  requestModels: {},
};

describeLive('REST API method editing against the emulator', () => {
  let apiId = '';
  let petsId = '';
  let removeFunction = async () => undefined as void;
  const apiPath = () => `/api/apigateway/rest-apis/${apiId}`;
  const methodPath = (httpMethod: string) =>
    `${apiPath()}/resources/${petsId}/methods/${httpMethod}`;

  async function deploy(): Promise<string> {
    await expectStatus(
      await sendJson(`${apiPath()}/deployments`, 'POST', { stageName: STAGE_NAME }),
      201,
    );
    const { stages } = await readJson<{ stages: RestStage[] }>(
      await app.request(`${apiPath()}/stages`),
      200,
    );
    return `${stages.find((stage) => stage.name === STAGE_NAME)?.invokeUrl ?? ''}/pets`;
  }

  beforeAll(async () => {
    const created = await sendJson('/api/apigateway/rest-apis', 'POST', {
      name: uniqueName(LIVE_NAME_PREFIX),
      endpointType: 'REGIONAL',
      ipAddressType: 'ipv4',
    });
    const { restApi } = await readJson<{ restApi: { id: string; rootResourceId: string } }>(
      created,
      201,
    );
    apiId = restApi.id;
    const { resource } = await readJson<{ resource: RestResource }>(
      await sendJson(`${apiPath()}/resources`, 'POST', {
        parentId: restApi.rootResourceId,
        pathPart: 'pets',
      }),
      201,
    );
    petsId = resource.id;
    await expectStatus(
      await sendJson(`${apiPath()}/resources/${petsId}/methods`, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'mock' },
      }),
      201,
    );
    await expectStatus(
      await sendJson(`${methodPath('GET')}/method-request`, 'PUT', OPEN_METHOD_REQUEST),
      200,
    );
    await expectStatus(
      await sendJson(`${methodPath('GET')}/integration-responses/200`, 'PUT', {
        selectionPattern: '',
        contentHandling: null,
        headerMappings: {},
        templates: { 'application/json': `{"greeting": "hello $input.params('name')"}` },
      }),
      200,
    );
  });

  afterAll(async () => {
    if (apiId) await app.request(apiPath(), { method: 'DELETE' });
    await removeFunction();
  });

  it('should answer through the mapping template and refuse a missing required parameter', async () => {
    // Act
    const invokeUrl = await deploy();
    const answered = await invokeDeployedApi(`${invokeUrl}?name=rex`);
    const refused = await invokeDeployedApi(invokeUrl);

    // Assert
    expect(answered.status, answered.body).toBe(200);
    expect(JSON.parse(answered.body)).toEqual({ greeting: 'hello rex' });
    expect(refused.status, refused.body).toBe(400);
  });

  it('should keep the integration responses when the integration request changes', async () => {
    // Act
    const { method } = await readJson<{ method: RestMethodDetail }>(
      await sendJson(`${methodPath('GET')}/integration-request`, 'PUT', {
        integration: { type: 'mock' },
        timeoutInMillis: 10000,
        passthroughBehavior: 'WHEN_NO_TEMPLATES',
        contentHandling: null,
        requestParameters: {},
        requestTemplates: { 'application/json': '{"statusCode": 200}' },
      }),
      200,
    );

    // Assert
    expect(method.integration).toMatchObject({
      type: 'MOCK',
      timeoutInMillis: 10000,
      passthroughBehavior: 'WHEN_NO_TEMPLATES',
    });
    expect(method.integrationResponses.map((response) => response.statusCode)).toEqual(['200']);
    expect(method.requestValidator).toBe('PARAMETERS');
  });

  it('should create and delete a method response with a header', async () => {
    // Act
    const { method } = await readJson<{ method: RestMethodDetail }>(
      await sendJson(`${methodPath('GET')}/method-responses`, 'POST', {
        statusCode: '404',
        headers: { 'X-Request-Id': false },
        models: { 'application/json': 'Error' },
      }),
      201,
    );
    const deleted = await app.request(`${methodPath('GET')}/method-responses/404`, {
      method: 'DELETE',
    });

    // Assert
    expect(method.methodResponses.find((response) => response.statusCode === '404')).toEqual({
      statusCode: '404',
      headers: { 'X-Request-Id': false },
      models: { 'application/json': 'Error' },
    });
    expect(deleted.status).toBe(204);
  });

  it('should answer the preflight and GET with the CORS headers after Enable CORS', async () => {
    // Arrange
    await expectStatus(
      await sendJson(`${apiPath()}/resources/${petsId}/cors`, 'POST', {
        gatewayResponses: ['DEFAULT_4XX'],
        methods: ['GET'],
        allowHeaders: 'Content-Type,Authorization',
        allowOrigin: '*',
        exposeHeaders: '',
        maxAge: 600,
        allowCredentials: false,
      }),
      200,
    );

    // Act
    const invokeUrl = await deploy();
    const preflight = await invokeDeployedApi(invokeUrl, {
      method: 'OPTIONS',
      headers: { Origin: 'https://example.com', 'Access-Control-Request-Method': 'GET' },
    });
    const answered = await invokeDeployedApi(`${invokeUrl}?name=rex`);

    // Assert
    expect(preflight.status, preflight.body).toBe(200);
    expect(preflight.headers['access-control-allow-origin']).toBe('*');
    expect(preflight.headers['access-control-allow-methods']).toBe('GET,OPTIONS');
    expect(preflight.headers['access-control-max-age']).toBe('600');
    expect(answered.headers['access-control-allow-origin']).toBe('*');
  });

  it('should refuse requests the Lambda token authorizer does not allow', async () => {
    // Arrange
    const testFunction = await createTestFunction(
      uniqueName(`${LIVE_NAME_PREFIX}-auth`),
      AUTHORIZER_SOURCE,
    );
    removeFunction = testFunction.remove;
    const { authorizer } = await readJson<{ authorizer: RestAuthorizer }>(
      await sendJson(`${apiPath()}/authorizers`, 'POST', {
        name: 'token-check',
        type: 'TOKEN',
        functionArn: testFunction.functionArn,
        grantPermission: true,
        credentials: null,
        identitySource: 'method.request.header.Authorization',
        identityValidationExpression: '',
        resultTtlInSeconds: 0,
        providerArns: [],
      }),
      201,
    );
    await expectStatus(
      await sendJson(`${methodPath('GET')}/method-request`, 'PUT', {
        ...OPEN_METHOD_REQUEST,
        authorizationType: 'CUSTOM',
        authorizerId: authorizer.id,
      }),
      200,
    );

    // Act
    const invokeUrl = `${await deploy()}?name=rex`;
    const missing = await invokeDeployedApi(invokeUrl);
    const denied = await invokeDeployedApi(invokeUrl, { headers: { Authorization: 'deny' } });
    const allowed = await invokeDeployedApi(invokeUrl, { headers: { Authorization: 'allow' } });
    const { result } = await readJson<{ result: { clientStatus: number; policy: string } }>(
      await sendJson(`${apiPath()}/authorizers/${authorizer.id}/test`, 'POST', {
        headers: { Authorization: 'allow' },
        stageVariables: {},
      }),
      200,
    );
    const deleteInUse = await app.request(`${apiPath()}/authorizers/${authorizer.id}`, {
      method: 'DELETE',
    });

    // Assert
    expect(missing.status, missing.body).toBe(401);
    expect(denied.status, denied.body).toBe(403);
    expect(allowed.status, allowed.body).toBe(200);
    // TestInvokeAuthorizer reports 0 when the authorizer returned a policy
    expect(result.clientStatus).toBe(0);
    expect(result.policy).toContain('Allow');
    expect(deleteInUse.status).toBe(409);
  });

  describe('models', () => {
    it('should create, refuse a taken name, update and delete a model', async () => {
      // Arrange
      const body = {
        name: 'Pet',
        description: '',
        contentType: 'application/json',
        schema: JSON.stringify({ type: 'object', required: ['name'] }),
      };

      // Act
      const created = await readJson<{ model: RestModel }>(
        await sendJson(`${apiPath()}/models`, 'POST', body),
        201,
      );
      const duplicate = await sendJson(`${apiPath()}/models`, 'POST', body);
      const updated = await readJson<{ model: RestModel }>(
        await sendJson(`${apiPath()}/models/Pet`, 'PUT', {
          description: 'A pet',
          schema: JSON.stringify({ type: 'object' }),
        }),
        200,
      );
      const deleted = await app.request(`${apiPath()}/models/Pet`, { method: 'DELETE' });
      const missing = await app.request(`${apiPath()}/models/Pet`);

      // Assert
      expect(created.model).toMatchObject({ name: 'Pet', contentType: 'application/json' });
      expect(duplicate.status).toBe(409);
      expect(updated.model).toMatchObject({ description: 'A pet', schema: '{"type":"object"}' });
      expect(deleted.status).toBe(204);
      expect(missing.status).toBe(404);
    });

    it('should check request bodies against the model and refuse to delete it while used', async () => {
      // Arrange
      await expectStatus(
        await sendJson(`${apiPath()}/models`, 'POST', {
          name: 'Order',
          description: '',
          contentType: 'application/json',
          schema: JSON.stringify({ type: 'object', required: ['item'] }),
        }),
        201,
      );
      await expectStatus(
        await sendJson(`${apiPath()}/resources/${petsId}/methods`, 'POST', {
          httpMethod: 'POST',
          integration: { type: 'mock' },
        }),
        201,
      );
      await expectStatus(
        await sendJson(`${methodPath('POST')}/method-request`, 'PUT', {
          ...OPEN_METHOD_REQUEST,
          requestValidator: 'BODY',
          requestParameters: {},
          requestModels: { 'application/json': 'Order' },
        }),
        200,
      );
      const url = await deploy();
      const post = (body: string) =>
        invokeDeployedApi(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });

      // Act
      const invalid = await post('{}');
      const valid = await post('{"item": "food"}');
      const deleteInUse = await app.request(`${apiPath()}/models/Order`, { method: 'DELETE' });

      // Assert
      expect(invalid.status, invalid.body).toBe(400);
      expect(valid.status, valid.body).toBe(200);
      expect(deleteInUse.status).toBe(409);
    });
  });
});
