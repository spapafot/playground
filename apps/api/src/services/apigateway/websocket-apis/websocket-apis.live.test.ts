import { afterEach, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  createTestFunction,
  emulatorHttpsAgent,
  expectStatus,
  LIVE_NAME_PREFIX,
  readJson,
  readLogMessages,
  removeLogGroup,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { WebSocketApiDetail, WebSocketRoute, WebSocketStage } from './websocket-mappers.js';
import { exchangeWebSocketMessage } from './websocket-test-client.js';

const API_PATH = '/api/apigateway/websocket-apis';
// A one-way route sends nothing back, so the test waits this long before calling it silent
const ONE_WAY_WAIT_MS = 1500;
const ANSWER_WAIT_MS = 5000;
const PONG = '{"pong": true}';
const ECHO_FUNCTION_SOURCE = `export const handler = async (event) => ({
  statusCode: 200,
  body: JSON.stringify({ route: event.requestContext.routeKey, body: event.body }),
});`;

// Lets a connection in only with ?token=good
const AUTHORIZER_SOURCE = `export const handler = async (event) => ({
  principalId: 'live-test',
  policyDocument: {
    Version: '2012-10-17',
    Statement: [{
      Action: 'execute-api:Invoke',
      Effect: event.queryStringParameters?.token === 'good' ? 'Allow' : 'Deny',
      Resource: event.methodArn,
    }],
  },
});`;

const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function send(url: string, action: string, waitMs = ANSWER_WAIT_MS): Promise<string | null> {
  return exchangeWebSocketMessage(url, JSON.stringify({ action }), emulatorHttpsAgent(), waitMs);
}

const ACCESS_LOG_FORMAT = '$context.requestId $context.routeKey $context.eventType $context.status';
const POLL_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 500;
const METRICS_WINDOW_MS = 10 * 60 * 1000;
const METRICS_PERIOD_SECONDS = 60;

interface MetricSeries {
  id: string;
  points: { value: number }[];
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function metricTotal(metrics: MetricSeries[], id: string): number {
  return (metrics.find((series) => series.id === id)?.points ?? []).reduce(
    (sum, point) => sum + point.value,
    0,
  );
}

/** Polls until a line matches, since the lines of one connection arrive one by one. */
async function waitForLogLine(logGroupName: string, pattern: RegExp): Promise<string[]> {
  let lines: string[] = [];
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    lines = await readLogMessages(logGroupName);
    if (lines.some((line) => pattern.test(line))) break;
    await wait(POLL_INTERVAL_MS);
  }
  return lines;
}

async function waitForMessageCount(stagePath: string, atLeast: number): Promise<MetricSeries[]> {
  let metrics: MetricSeries[] = [];
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const endTime = Date.now() + METRICS_PERIOD_SECONDS * 1000;
    const query = `startTime=${endTime - METRICS_WINDOW_MS}&endTime=${endTime}&period=${METRICS_PERIOD_SECONDS}`;
    metrics = (
      await readJson<{ metrics: MetricSeries[] }>(
        await app.request(`${stagePath}/metrics?${query}`),
        200,
      )
    ).metrics;
    if (metricTotal(metrics, 'messageCount') >= atLeast) break;
    await wait(POLL_INTERVAL_MS);
  }
  return metrics;
}

function sendText(url: string, text: string): Promise<string | null> {
  return exchangeWebSocketMessage(url, text, emulatorHttpsAgent(), ANSWER_WAIT_MS);
}

/** An auto-deploy stage takes a moment to pick up a route change, so this polls for it. */
async function waitForAnswer(url: string, text: string, pattern: RegExp): Promise<string | null> {
  let answer: string | null = null;
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    answer = await sendText(url, text);
    if (answer !== null && pattern.test(answer)) break;
    await wait(POLL_INTERVAL_MS);
  }
  return answer;
}

function stageUrl(stages: WebSocketStage[], name: string): string {
  const url = stages.find((stage) => stage.name === name)?.url;
  expect(url, `stage ${name}`).toMatch(/^wss:\/\//);
  return url ?? '';
}

describeLive('API Gateway WebSocket APIs (live)', () => {
  it('should create an API whose routes answer through an auto-deploy stage', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const echo = await createTestFunction(name, ECHO_FUNCTION_SOURCE);
    cleanups.push(echo.remove);

    // Act
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          {
            routeKey: 'ping',
            integration: { type: 'mock', responseBody: PONG },
            twoWay: true,
          },
          {
            routeKey: '$default',
            integration: { type: 'lambda', functionArn: echo.functionArn, grantPermission: true },
            twoWay: true,
          },
        ],
        stage: { name: 'production', autoDeploy: true },
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await app.request(`${API_PATH}/${api.id}/stages`),
      200,
    );
    const url = stageUrl(stages, 'production');

    // Assert
    expect(await send(url, 'ping')).toBe(PONG);
    expect(JSON.parse((await send(url, 'other')) ?? '{}')).toEqual({
      route: '$default',
      body: JSON.stringify({ action: 'other' }),
    });
  });

  it('should change, deploy and delete routes', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        description: 'Live test',
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [],
        stage: null,
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const created = await readJson<{ routes: WebSocketRoute[] }>(
      await sendJson(`${API_PATH}/${api.id}/routes`, 'POST', {
        routeKey: 'ping',
        integration: { type: 'mock', responseBody: PONG },
        twoWay: true,
      }),
      201,
    );
    const ping = created.routes.find((route) => route.routeKey === 'ping');
    await readJson(
      await sendJson(`${API_PATH}/${api.id}/stages`, 'POST', {
        name: 'manual',
        description: '',
        autoDeploy: false,
      }),
      201,
    );

    // Act
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await sendJson(`${API_PATH}/${api.id}/deployments`, 'POST', {
        stageName: 'manual',
        description: 'First',
      }),
      201,
    );
    const url = stageUrl(stages, 'manual');
    const twoWayAnswer = await send(url, 'ping');
    const updated = await readJson<{ routes: WebSocketRoute[] }>(
      await sendJson(`${API_PATH}/${api.id}/routes/${ping?.id}`, 'PUT', {
        integration: { type: 'mock', responseBody: PONG },
        twoWay: false,
      }),
      200,
    );
    await readJson(
      await sendJson(`${API_PATH}/${api.id}/deployments`, 'POST', {
        stageName: 'manual',
        description: '',
      }),
      201,
    );
    const oneWayAnswer = await send(url, 'ping', ONE_WAY_WAIT_MS);
    await expectStatus(
      await app.request(`${API_PATH}/${api.id}/routes/${ping?.id}`, { method: 'DELETE' }),
      204,
    );
    const { routes: remaining } = await readJson<{ routes: WebSocketRoute[] }>(
      await app.request(`${API_PATH}/${api.id}/routes`),
      200,
    );

    // Assert
    expect(ping).toMatchObject({
      twoWay: true,
      integration: { type: 'mock', responseBody: PONG },
    });
    expect(twoWayAnswer).toBe(PONG);
    expect(updated.routes).toEqual([expect.objectContaining({ routeKey: 'ping', twoWay: false })]);
    expect(oneWayAnswer).toBeNull();
    expect(remaining).toEqual([]);
  });

  it('should rename an API and change its route selection expression', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        description: 'Before',
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'dualstack',
        routes: [],
        stage: null,
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));

    // Act
    await readJson(
      await sendJson(`${API_PATH}/${api.id}`, 'PUT', {
        name: `${name}-renamed`,
        description: '',
        routeSelectionExpression: '$request.body.type',
        apiKeySelectionExpression: '$context.authorizer.usageIdentifierKey',
      }),
      200,
    );
    const { api: loaded } = await readJson<{ api: WebSocketApiDetail }>(
      await app.request(`${API_PATH}/${api.id}`),
      200,
    );

    // Assert
    expect(loaded).toMatchObject({
      name: `${name}-renamed`,
      description: null,
      routeSelectionExpression: '$request.body.type',
      apiKeySelectionExpression: '$context.authorizer.usageIdentifierKey',
      ipAddressType: 'dualstack',
    });
    expect(loaded.apiEndpoint).toMatch(/^wss:\/\//);
  });

  it('should tag the API through the HTTP API tag routes', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [],
        stage: null,
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const tagsPath = `/api/apigateway/http-apis/${api.id}/tags`;

    // Act
    await expectStatus(
      await sendJson(tagsPath, 'PUT', { tags: { team: 'chat', env: 'dev' } }),
      204,
    );
    await expectStatus(await sendJson(tagsPath, 'PUT', { tags: { team: 'chat' } }), 204);
    const { tags } = await readJson<{ tags: Record<string, string> }>(
      await app.request(tagsPath),
      200,
    );

    // Assert
    expect(tags).toEqual({ team: 'chat' });
  });

  it('should let a Lambda authorizer on $connect decide who connects', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const authorizerFunction = await createTestFunction(`${name}-auth`, AUTHORIZER_SOURCE);
    cleanups.push(authorizerFunction.remove);
    // The emulator cannot connect through a mock $connect integration
    const echo = await createTestFunction(name, ECHO_FUNCTION_SOURCE);
    cleanups.push(echo.remove);
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          {
            routeKey: '$connect',
            integration: { type: 'lambda', functionArn: echo.functionArn, grantPermission: true },
            twoWay: false,
          },
          { routeKey: 'ping', integration: { type: 'mock', responseBody: PONG }, twoWay: true },
        ],
        stage: { name: 'production', autoDeploy: false },
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const apiPath = `${API_PATH}/${api.id}`;

    // Act
    const { authorizer } = await readJson<{ authorizer: { id: string } }>(
      await sendJson(`${apiPath}/authorizers`, 'POST', {
        name: 'token',
        functionArn: authorizerFunction.functionArn,
        grantPermission: true,
        identitySources: ['route.request.querystring.token'],
      }),
      201,
    );
    const { routes } = await readJson<{ routes: WebSocketRoute[] }>(
      await app.request(`${apiPath}/routes`),
      200,
    );
    const connectId = routes.find((route) => route.routeKey === '$connect')?.id ?? '';
    const { routes: authorized } = await readJson<{ routes: WebSocketRoute[] }>(
      await sendJson(`${apiPath}/routes/${connectId}/authorization`, 'PUT', {
        authorizationType: 'CUSTOM',
        authorizerId: authorizer.id,
        apiKeyRequired: false,
      }),
      200,
    );
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await sendJson(`${apiPath}/deployments`, 'POST', {
        stageName: 'production',
        description: '',
      }),
      201,
    );
    const url = stageUrl(stages, 'production');

    // Assert
    expect(authorized.find((route) => route.id === connectId)).toMatchObject({
      authorizationType: 'CUSTOM',
      authorizerId: authorizer.id,
    });
    expect(await send(`${url}?token=good`, 'ping')).toBe(PONG);
    await expect(send(url, 'ping')).rejects.toThrow('handshake answered 401');
    await expect(send(`${url}?token=bad`, 'ping')).rejects.toThrow('handshake answered 403');
  });

  it('should write access log lines and count the messages of a stage', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const logGroupName = `${name}-access`;
    await readJson(
      await sendJson('/api/cloudwatch/log-groups', 'POST', { name: logGroupName }),
      201,
    );
    cleanups.push(() => removeLogGroup(logGroupName));
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          { routeKey: '$default', integration: { type: 'mock', responseBody: PONG }, twoWay: true },
        ],
        stage: { name: 'production', autoDeploy: true },
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const stagePath = `${API_PATH}/${api.id}/stages/production`;
    const destinationArn = `arn:aws:logs:us-east-1:000000000000:log-group:${logGroupName}`;

    // Act
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await sendJson(`${stagePath}/access-log`, 'PUT', {
        destinationArn,
        format: ACCESS_LOG_FORMAT,
      }),
      200,
    );
    const answer = await send(stageUrl(stages, 'production'), 'ping');
    const lines = await waitForLogLine(logGroupName, / \$default MESSAGE 200$/);
    const metrics = await waitForMessageCount(stagePath, 1);
    const { stages: cleared } = await readJson<{ stages: WebSocketStage[] }>(
      await app.request(`${stagePath}/access-log`, { method: 'DELETE' }),
      200,
    );

    // Assert
    expect(stages[0]?.accessLog).toEqual({ destinationArn, format: ACCESS_LOG_FORMAT });
    expect(answer).toBe(PONG);
    expect(lines).toContainEqual(expect.stringMatching(/ \$connect CONNECT 200$/));
    expect(lines).toContainEqual(expect.stringMatching(/ \$default MESSAGE 200$/));
    expect(metricTotal(metrics, 'messageCount')).toBeGreaterThanOrEqual(1);
    expect(metrics.map((series) => series.id)).toEqual([
      'messageCount',
      'integrationLatency',
      'clientError',
      'executionError',
      'integrationError',
    ]);
    expect(cleared[0]?.accessLog).toBeNull();
  });

  it('should check messages against one model, then against the model their kind selects', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          { routeKey: 'send', integration: { type: 'mock', responseBody: PONG }, twoWay: true },
        ],
        stage: { name: 'production', autoDeploy: true },
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const apiPath = `${API_PATH}/${api.id}`;
    async function addModel(modelName: string, field: string): Promise<{ id: string }> {
      const { model } = await readJson<{ model: { id: string } }>(
        await sendJson(`${apiPath}/models`, 'POST', {
          name: modelName,
          description: '',
          contentType: 'application/json',
          schema: JSON.stringify({
            $schema: 'http://json-schema.org/draft-04/schema#',
            type: 'object',
            required: [field],
          }),
        }),
        201,
      );
      return model;
    }
    const textModel = await addModel('TextMessage', 'text');
    await addModel('ImageMessage', 'url');
    const { routes } = await readJson<{ routes: WebSocketRoute[] }>(
      await app.request(`${apiPath}/routes`),
      200,
    );
    const routeId = routes.find((route) => route.routeKey === 'send')?.id ?? '';
    const modelsPath = `${apiPath}/routes/${routeId}/request-models`;
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await app.request(`${apiPath}/stages`),
      200,
    );
    const url = stageUrl(stages, 'production');

    // Act
    const { routes: single } = await readJson<{ routes: WebSocketRoute[] }>(
      await sendJson(modelsPath, 'PUT', {
        modelSelectionExpression: null,
        models: [{ key: '$default', modelName: 'TextMessage' }],
      }),
      200,
    );
    const refused = await waitForAnswer(url, '{"action":"send"}', /Invalid request body/);
    const accepted = await sendText(url, '{"action":"send","text":"hi"}');
    const { routes: selected } = await readJson<{ routes: WebSocketRoute[] }>(
      await sendJson(modelsPath, 'PUT', {
        modelSelectionExpression: '$request.body.kind',
        models: [
          { key: 'image', modelName: 'ImageMessage' },
          { key: '$default', modelName: 'TextMessage' },
        ],
      }),
      200,
    );
    const imageWithText = await waitForAnswer(
      url,
      '{"action":"send","kind":"image","text":"hi"}',
      /Invalid request body/,
    );
    const imageWithUrl = await sendText(url, '{"action":"send","kind":"image","url":"u"}');
    const otherWithText = await sendText(url, '{"action":"send","kind":"other","text":"hi"}');
    const { routes: imageOnly } = await readJson<{ routes: WebSocketRoute[] }>(
      await sendJson(modelsPath, 'PUT', {
        modelSelectionExpression: '$request.body.kind',
        models: [{ key: 'image', modelName: 'ImageMessage' }],
      }),
      200,
    );
    const inUse = await app.request(`${apiPath}/models/${textModel.id}`, { method: 'DELETE' });
    await readJson(
      await sendJson(modelsPath, 'PUT', { modelSelectionExpression: null, models: [] }),
      200,
    );
    const passed = await waitForAnswer(url, '{"action":"send","kind":"image"}', /pong/);

    // Assert
    expect(single.find((route) => route.id === routeId)).toMatchObject({
      modelSelectionExpression: null,
      requestModels: { $default: 'TextMessage' },
    });
    expect(refused).toContain('Invalid request body');
    expect(accepted).toBe(PONG);
    expect(selected.find((route) => route.id === routeId)).toMatchObject({
      modelSelectionExpression: '$request.body.kind',
      requestModels: { image: 'ImageMessage', $default: 'TextMessage' },
    });
    expect(imageWithText).toContain('Invalid request body');
    expect(imageWithUrl).toBe(PONG);
    expect(otherWithText).toBe(PONG);
    expect(imageOnly.find((route) => route.id === routeId)?.requestModels).toEqual({
      image: 'ImageMessage',
    });
    expect(inUse.status).toBe(204);
    expect(passed).toBe(PONG);
  });

  it('should shape what a Lambda function without proxy gets and returns with templates', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const echo = await createTestFunction(
      name,
      'export const handler = async (event) => ({ got: event });',
    );
    cleanups.push(echo.remove);
    const lambdaRoute = (routeKey: string, request: string, response: string) => ({
      routeKey,
      integration: {
        type: 'lambda',
        functionArn: echo.functionArn,
        grantPermission: true,
        templates: { request, response },
      },
      twoWay: true,
    });
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          lambdaRoute(
            'shaped',
            '{"text": "$input.path(\'$.text\')", "route": "$context.routeKey"}',
            '{"reply": "$input.path(\'$.got.text\')", "route": "$input.path(\'$.got.route\')"}',
          ),
          lambdaRoute('raw', '{"text": "$input.path(\'$.text\')"}', ''),
        ],
        stage: { name: 'production', autoDeploy: true },
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const apiPath = `${API_PATH}/${api.id}`;
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await app.request(`${apiPath}/stages`),
      200,
    );
    const url = stageUrl(stages, 'production');

    // Act
    const { routes } = await readJson<{ routes: WebSocketRoute[] }>(
      await app.request(`${apiPath}/routes`),
      200,
    );
    const shaped = await waitForAnswer(url, '{"action":"shaped","text":"hello"}', /reply/);
    const raw = await sendText(url, '{"action":"raw","text":"hi","extra":1}');

    // Assert
    expect(routes.find((route) => route.routeKey === 'raw')?.integration).toMatchObject({
      type: 'lambda',
      functionArn: echo.functionArn,
      templates: { request: '{"text": "$input.path(\'$.text\')"}', response: null },
    });
    expect(shaped).toBe('{"reply": "hello", "route": "shaped"}');
    expect(JSON.parse(raw ?? '')).toEqual({ got: { text: 'hi' } });
  });

  it("should let only callers with a key of the stage's usage plan connect", async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    // The emulator cannot connect through a mock $connect integration
    const echo = await createTestFunction(name, ECHO_FUNCTION_SOURCE);
    cleanups.push(echo.remove);
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          {
            routeKey: '$connect',
            integration: { type: 'lambda', functionArn: echo.functionArn, grantPermission: true },
            twoWay: false,
          },
          { routeKey: 'ping', integration: { type: 'mock', responseBody: PONG }, twoWay: true },
        ],
        stage: { name: 'production', autoDeploy: false },
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const apiPath = `${API_PATH}/${api.id}`;
    const keyValue = `${name}-key-value`;
    const { apiKey } = await readJson<{ apiKey: { id: string } }>(
      await sendJson('/api/apigateway/api-keys', 'POST', {
        name,
        description: '',
        enabled: true,
        value: keyValue,
        tags: {},
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/api-keys/${apiKey.id}`, { method: 'DELETE' }));
    const { routes } = await readJson<{ routes: WebSocketRoute[] }>(
      await app.request(`${apiPath}/routes`),
      200,
    );
    const connectId = routes.find((route) => route.routeKey === '$connect')?.id ?? '';

    // Act
    const { routes: required } = await readJson<{ routes: WebSocketRoute[] }>(
      await sendJson(`${apiPath}/routes/${connectId}/authorization`, 'PUT', {
        authorizationType: 'NONE',
        authorizerId: null,
        apiKeyRequired: true,
      }),
      200,
    );
    const { usagePlan } = await readJson<{
      usagePlan: {
        id: string;
        apiStages: { apiName: string | null; apiProtocol: string | null }[];
      };
    }>(
      await sendJson('/api/apigateway/usage-plans', 'POST', {
        name,
        description: '',
        throttle: null,
        quota: null,
        apiStages: [{ apiId: api.id, stage: 'production' }],
        tags: {},
      }),
      201,
    );
    cleanups.push(() =>
      app.request(`/api/apigateway/usage-plans/${usagePlan.id}`, { method: 'DELETE' }),
    );
    await expectStatus(
      await sendJson(`/api/apigateway/usage-plans/${usagePlan.id}/keys`, 'POST', {
        keyId: apiKey.id,
      }),
      204,
    );
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await sendJson(`${apiPath}/deployments`, 'POST', {
        stageName: 'production',
        description: '',
      }),
      201,
    );
    const url = stageUrl(stages, 'production');
    const agent = emulatorHttpsAgent();
    const ping = JSON.stringify({ action: 'ping' });

    // Assert
    expect(required.find((route) => route.id === connectId)?.apiKeyRequired).toBe(true);
    expect(usagePlan.apiStages).toEqual([
      expect.objectContaining({ apiName: name, apiProtocol: 'WEBSOCKET' }),
    ]);
    expect(
      await exchangeWebSocketMessage(url, ping, agent, ANSWER_WAIT_MS, { 'x-api-key': keyValue }),
    ).toBe(PONG);
    await expect(send(url, 'ping')).rejects.toThrow('handshake answered 403');
    await expect(
      exchangeWebSocketMessage(url, ping, agent, ANSWER_WAIT_MS, { 'x-api-key': `${keyValue}-x` }),
    ).rejects.toThrow('handshake answered 403');
  });

  it('should fill the mock response template from the message', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-ws`);
    const { api } = await readJson<{ api: WebSocketApiDetail }>(
      await sendJson(API_PATH, 'POST', {
        name,
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          {
            routeKey: 'echo',
            integration: { type: 'mock', responseBody: '{"echo": "$input.path(\'$.text\')"}' },
            twoWay: true,
          },
        ],
        stage: { name: 'production', autoDeploy: true },
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const { stages } = await readJson<{ stages: WebSocketStage[] }>(
      await app.request(`${API_PATH}/${api.id}/stages`),
      200,
    );

    // Act
    const answer = await waitForAnswer(
      stageUrl(stages, 'production'),
      '{"action":"echo","text":"hello"}',
      /echo/,
    );

    // Assert
    expect(answer).toBe('{"echo": "hello"}');
  });
});
