import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  expectStatus,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { ApiKeyDetail } from '../api-keys/api-keys-service.js';
import type { RestApiDetail, RestStage } from '../rest-apis/rest-api-mappers.js';
import type { UsagePlan, UsagePlanKey } from './usage-plans-service.js';

const QUOTA = 2;
const STAGE = 'live';

describeLive('REST API keys and usage plans against the emulator', () => {
  const created = { apiId: '', keyId: '', planId: '' };

  afterAll(async () => {
    if (created.planId) {
      // The plan still has its API stage, which the delete removes first
      await expectStatus(
        await app.request(`/api/apigateway/usage-plans/${created.planId}`, { method: 'DELETE' }),
        204,
      );
    }
    if (created.keyId) {
      await app.request(`/api/apigateway/api-keys/${created.keyId}`, { method: 'DELETE' });
    }
    if (created.apiId) {
      await app.request(`/api/apigateway/rest-apis/${created.apiId}`, { method: 'DELETE' });
    }
  });

  it('should let only callers with a key of the plan through, up to its quota', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const { restApi } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name,
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      }),
      201,
    );
    created.apiId = restApi.id;
    const apiPath = `/api/apigateway/rest-apis/${restApi.id}`;
    const methodPath = `${apiPath}/resources/${restApi.rootResourceId ?? ''}/methods/GET`;
    await expectStatus(
      await sendJson(`${apiPath}/resources/${restApi.rootResourceId ?? ''}/methods`, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'mock' },
      }),
      201,
    );
    await expectStatus(
      await sendJson(`${methodPath}/method-request`, 'PUT', {
        authorizationType: 'NONE',
        authorizerId: null,
        authorizationScopes: [],
        apiKeyRequired: true,
        requestValidator: 'NONE',
        operationName: '',
        requestParameters: {},
        requestModels: {},
      }),
      200,
    );
    await expectStatus(
      await sendJson(`${apiPath}/deployments`, 'POST', { stageName: STAGE, description: '' }),
      201,
    );
    const { apiKey } = await readJson<{ apiKey: ApiKeyDetail }>(
      await sendJson('/api/apigateway/api-keys', 'POST', {
        name,
        description: '',
        enabled: true,
        tags: { team: 'web' },
      }),
      201,
    );
    created.keyId = apiKey.id;
    const { usagePlan } = await readJson<{ usagePlan: UsagePlan }>(
      await sendJson('/api/apigateway/usage-plans', 'POST', {
        name,
        description: 'Live test',
        throttle: null,
        quota: { limit: QUOTA, period: 'DAY' },
        apiStages: [{ apiId: restApi.id, stage: STAGE }],
        tags: {},
      }),
      201,
    );
    created.planId = usagePlan.id;
    await expectStatus(
      await sendJson(`/api/apigateway/usage-plans/${usagePlan.id}/keys`, 'POST', {
        keyId: apiKey.id,
      }),
      204,
    );
    const { stages } = await readJson<{ stages: RestStage[] }>(
      await app.request(`${apiPath}/stages`),
      200,
    );
    const invokeUrl = stages[0]?.invokeUrl ?? '';
    const withKey = { headers: { 'x-api-key': apiKey.value ?? '' } };

    // Act
    const withoutKey = await invokeDeployedApi(invokeUrl);
    const allowed = [await invokeDeployedApi(invokeUrl, withKey)];
    allowed.push(await invokeDeployedApi(invokeUrl, withKey));
    const overQuota = await invokeDeployedApi(invokeUrl, withKey);
    const { keys } = await readJson<{ keys: UsagePlanKey[] }>(
      await app.request(`/api/apigateway/usage-plans/${usagePlan.id}/keys`),
      200,
    );
    const { usagePlans } = await readJson<{ usagePlans: UsagePlan[] }>(
      await app.request(`/api/apigateway/api-keys/${apiKey.id}/usage-plans`),
      200,
    );

    // Assert
    expect(withoutKey.status).toBe(403);
    expect(allowed.map((response) => response.status)).toEqual([200, 200]);
    expect(overQuota.status).toBe(429);
    expect(keys).toEqual([
      { id: apiKey.id, name, type: 'API_KEY', usedToday: QUOTA, remaining: 0 },
    ]);
    expect(usagePlans.map((plan) => plan.id)).toEqual([usagePlan.id]);
    expect(apiKey.tags).toEqual({ team: 'web' });
  });

  it('should change the limits of a plan, then delete it', async () => {
    // Arrange
    const { usagePlan } = await readJson<{ usagePlan: UsagePlan }>(
      await sendJson('/api/apigateway/usage-plans', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        description: '',
        throttle: { rateLimit: 5, burstLimit: 10 },
        quota: null,
        apiStages: [],
        tags: {},
      }),
      201,
    );
    const updated = await readJson<{ usagePlan: UsagePlan }>(
      await sendJson(`/api/apigateway/usage-plans/${usagePlan.id}`, 'PUT', {
        name: usagePlan.name,
        description: 'Changed',
        throttle: null,
        quota: { limit: 10, period: 'WEEK' },
      }),
      200,
    );

    // Act
    const deleted = await app.request(`/api/apigateway/usage-plans/${usagePlan.id}`, {
      method: 'DELETE',
    });
    const afterDelete = await app.request(`/api/apigateway/usage-plans/${usagePlan.id}`);

    // Assert
    expect(updated.usagePlan).toMatchObject({
      description: 'Changed',
      throttle: null,
      quota: { limit: 10, period: 'WEEK' },
    });
    expect(deleted.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });
});
