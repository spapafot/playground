import { afterEach, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  createTestGateway,
  expectStatus,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { AgentCoreGateway, AgentCoreTarget } from './agentcore-targets-service.js';

const TARGETS_PATH = '/api/apigateway/agentcore-targets';
const DELETE_POLL_ATTEMPTS = 20;
const DELETE_POLL_INTERVAL_MS = 250;
const PETS_DEFINITION = JSON.stringify({
  openapi: '3.0.1',
  info: { title: 'pets', version: '1' },
  paths: {
    '/pets': {
      get: {
        operationId: 'listPets',
        responses: { 200: { description: 'The pets' } },
        'x-amazon-apigateway-integration': {
          type: 'mock',
          requestTemplates: { 'application/json': '{"statusCode": 200}' },
        },
      },
    },
  },
});

const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function listTargets(): Promise<AgentCoreTarget[]> {
  return (await readJson<{ targets: AgentCoreTarget[] }>(await app.request(TARGETS_PATH), 200))
    .targets;
}

/** Deleting a target is asynchronous: it stays listed while it is DELETING. */
async function waitUntilGone(targetId: string): Promise<boolean> {
  for (let attempt = 0; attempt < DELETE_POLL_ATTEMPTS; attempt += 1) {
    if (!(await listTargets()).some((target) => target.targetId === targetId)) return true;
    await new Promise((resolve) => setTimeout(resolve, DELETE_POLL_INTERVAL_MS));
  }
  return false;
}

describeLive('API Gateway AgentCore targets (live)', () => {
  it('should add a REST API stage to a gateway, list it and delete it', async () => {
    // Arrange
    const name = uniqueName(`${LIVE_NAME_PREFIX}-act`);
    const { restApi } = await readJson<{ restApi: { id: string } }>(
      await sendJson('/api/apigateway/imports/rest', 'POST', {
        body: PETS_DEFINITION,
        endpointType: 'REGIONAL',
        failOnWarnings: true,
      }),
      201,
    );
    cleanups.push(() =>
      app.request(`/api/apigateway/rest-apis/${restApi.id}`, { method: 'DELETE' }),
    );
    await readJson(
      await sendJson(`/api/apigateway/rest-apis/${restApi.id}/deployments`, 'POST', {
        stageName: 'dev',
        description: '',
      }),
      201,
    );
    const gateway = await createTestGateway(name);
    cleanups.push(gateway.remove);

    // Act
    const { gateways } = await readJson<{ gateways: AgentCoreGateway[] }>(
      await app.request(`${TARGETS_PATH}/gateways`),
      200,
    );
    const { target } = await readJson<{ target: AgentCoreTarget }>(
      await sendJson(TARGETS_PATH, 'POST', {
        gatewayId: gateway.gatewayId,
        name: 'pets-tools',
        description: 'Pets API tools',
        restApiId: restApi.id,
        stage: 'dev',
        toolFilters: [{ path: '/pets', methods: ['GET'] }],
      }),
      201,
    );
    const listed = (await listTargets()).find((item) => item.targetId === target.targetId);
    await expectStatus(
      await app.request(`${TARGETS_PATH}/${gateway.gatewayId}/${target.targetId}`, {
        method: 'DELETE',
      }),
      204,
    );

    // Assert
    expect(gateways.map((item) => item.id)).toContain(gateway.gatewayId);
    expect(listed).toMatchObject({
      gatewayId: gateway.gatewayId,
      gatewayName: name,
      name: 'pets-tools',
      description: 'Pets API tools',
      restApiId: restApi.id,
      stage: 'dev',
      toolFilters: [{ path: '/pets', methods: ['GET'] }],
    });
    expect(await waitUntilGone(target.targetId)).toBe(true);
  });

  it('should refuse a target without tool filters', async () => {
    // Act
    const response = await sendJson(TARGETS_PATH, 'POST', {
      gatewayId: 'missing',
      name: 'pets-tools',
      restApiId: 'missing',
      stage: 'dev',
      toolFilters: [],
    });

    // Assert
    expect(response.status).toBe(400);
  });
});
