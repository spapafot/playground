import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { MetricQueryDefinition, MetricQuerySummary } from './metric-queries-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const BASE_PATH = '/api/cloudwatch/metric-queries';

const app = liveApp();
const createdIds: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

afterAll(async () => {
  await Promise.all(
    createdIds.map((id) => app.request(`${BASE_PATH}/${id}`, { method: 'DELETE' })),
  );
});

describeLive('Query Studio saved queries against the emulator', () => {
  it('should save, rename, list and delete a query in a folder, refusing a taken path', async () => {
    // Arrange
    const path = `${uniqueName('lc-cw-mq')}/latency`;
    const body = { path, expression: 'SELECT AVG(CPUUtilization) FROM "AWS/EC2"', type: 'SQL' };

    // Act
    const created = await sendJson(BASE_PATH, 'POST', body);
    const { query } = (await created.json()) as { query: MetricQueryDefinition };
    createdIds.push(query.id);
    const duplicate = await sendJson(BASE_PATH, 'POST', body);
    const renamed = await sendJson(`${BASE_PATH}/${query.id}`, 'PUT', {
      ...body,
      path: `${path}-renamed`,
    });
    const listResponse = await app.request(BASE_PATH);
    const { queries } = (await listResponse.json()) as { queries: MetricQuerySummary[] };
    const deleted = await app.request(`${BASE_PATH}/${query.id}`, { method: 'DELETE' });
    const readAfterDelete = await app.request(`${BASE_PATH}/${query.id}`);

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect(query).toMatchObject({ path, type: 'SQL', expression: body.expression });
    expect(duplicate.status).toBe(HTTP_CONFLICT);
    expect(renamed.status).toBe(200);
    expect(queries.find((item) => item.id === query.id)?.path).toBe(`${path}-renamed`);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(readAfterDelete.status).toBe(HTTP_NOT_FOUND);
  });
});
