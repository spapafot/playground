import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { HttpApiDetail, HttpStage } from '../http-apis/http-api-mappers.js';

const CALLS = 3;
const WINDOW_MS = 10 * 60 * 1000;
const PERIOD_SECONDS = 60;
const POLL_ATTEMPTS = 20;
const POLL_INTERVAL_MS = 500;

interface Series {
  id: string;
  points: { value: number }[];
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function total(series: Series[], id: string): number {
  return (series.find((entry) => entry.id === id)?.points ?? []).reduce(
    (sum, point) => sum + point.value,
    0,
  );
}

describeLive('HTTP API stage metrics against the emulator', () => {
  let apiId = '';

  afterAll(async () => {
    if (apiId) await app.request(`/api/apigateway/http-apis/${apiId}`, { method: 'DELETE' });
  });

  it('should count the calls that reach a route of the stage', async () => {
    // Arrange
    const { api } = await readJson<{ api: HttpApiDetail }>(
      await sendJson('/api/apigateway/http-apis', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        ipAddressType: 'ipv4',
        integrations: [
          { key: 'health', type: 'http', method: 'GET', url: 'https://127.0.0.1/health' },
        ],
        routes: [{ method: 'GET', path: '/health', integrationKey: 'health' }],
        stages: [{ name: 'metrics', autoDeploy: true }],
      }),
      201,
    );
    apiId = api.id;
    const stagePath = `/api/apigateway/http-apis/${apiId}/stages/metrics`;
    const { stage } = await readJson<{ stage: HttpStage }>(await app.request(stagePath), 200);
    for (let call = 0; call < CALLS; call += 1) {
      await invokeDeployedApi(`${stage.invokeUrl ?? ''}/health`);
    }

    // Act
    let metrics: Series[] = [];
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const endTime = Date.now() + PERIOD_SECONDS * 1000;
      const query = `startTime=${endTime - WINDOW_MS}&endTime=${endTime}&period=${PERIOD_SECONDS}`;
      metrics = (
        await readJson<{ metrics: Series[] }>(
          await app.request(`${stagePath}/metrics?${query}`),
          200,
        )
      ).metrics;
      if (total(metrics, 'count') >= CALLS) break;
      await wait(POLL_INTERVAL_MS);
    }

    // Assert
    expect(total(metrics, 'count')).toBe(CALLS);
    expect(metrics.map((series) => series.id)).toEqual([
      'count',
      'errors4xx',
      'errors5xx',
      'latency',
      'dataProcessed',
    ]);
  });
});
