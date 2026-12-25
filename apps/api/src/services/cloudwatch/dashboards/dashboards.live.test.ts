import { expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { DashboardDetail, DashboardSummary } from './dashboards-service.js';

const HTTP_NO_CONTENT = 204;

const app = liveApp();

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function dashboardPath(name: string): string {
  return `/api/cloudwatch/dashboards/${encodeURIComponent(name)}`;
}

describeLive('CloudWatch dashboards against the emulator', () => {
  it('should create, list, save, read and delete a dashboard', async () => {
    // Arrange
    const name = uniqueName('lc-cw-dash');
    const body = JSON.stringify({
      widgets: [
        {
          type: 'text',
          x: 0,
          y: 0,
          width: 12,
          height: 3,
          properties: { markdown: '# Orders' },
        },
      ],
    });

    // Act
    const created = await sendJson('/api/cloudwatch/dashboards', 'POST', {
      name,
      tags: { team: 'lc-cw' },
    });
    const duplicate = await sendJson('/api/cloudwatch/dashboards', 'POST', { name });
    const listed = await app.request('/api/cloudwatch/dashboards');
    const saved = await sendJson(dashboardPath(name), 'PUT', { body });
    const invalid = await sendJson(dashboardPath(name), 'PUT', { body: '{not json' });
    const read = await app.request(dashboardPath(name));
    const deleted = await app.request(dashboardPath(name), { method: 'DELETE' });
    const afterDelete = await app.request(dashboardPath(name));

    // Assert
    expect(created.status).toBe(201);
    const dashboard = ((await created.json()) as { dashboard: DashboardDetail }).dashboard;
    expect(dashboard).toEqual({
      name,
      arn: `arn:aws:cloudwatch::000000000000:dashboard/${name}`,
      body: '{"widgets":[]}',
    });
    expect(duplicate.status).toBe(409);
    const { dashboards } = (await listed.json()) as { dashboards: DashboardSummary[] };
    // The reported size is not the body's length (1.0.1111 reports 38 for this 14-byte body)
    expect(dashboards.find((entry) => entry.name === name)?.size).toBeGreaterThan(0);
    expect(await saved.json()).toEqual({ validationMessages: [] });
    expect(invalid.status).toBe(400);
    expect(((await read.json()) as { dashboard: DashboardDetail }).dashboard.body).toBe(body);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(afterDelete.status).toBe(404);
  });

  it('should refuse a save that started from an old body, and take the second one', async () => {
    // Arrange
    const name = uniqueName('lc-eve-dash');
    const textBody = (markdown: string) =>
      JSON.stringify({ widgets: [{ type: 'text', properties: { markdown } }] });
    await sendJson('/api/cloudwatch/dashboards', 'POST', { name, body: textBody('opened') });
    await sendJson(dashboardPath(name), 'PUT', { body: textBody('changed elsewhere') });

    try {
      // Act
      const refused = await sendJson(dashboardPath(name), 'PUT', {
        body: textBody('mine'),
        loaded: textBody('opened'),
      });
      const afterRefusal = await app.request(dashboardPath(name));
      const saved = await sendJson(dashboardPath(name), 'PUT', {
        body: textBody('mine'),
        loaded: textBody('changed elsewhere'),
      });

      // Assert
      expect(refused.status).toBe(409);
      expect(((await afterRefusal.json()) as { dashboard: DashboardDetail }).dashboard.body).toBe(
        textBody('changed elsewhere'),
      );
      expect(saved.status).toBe(200);
    } finally {
      await app.request(dashboardPath(name), { method: 'DELETE' });
    }
  });

  it('should save a dashboard as another and rename it with its tags', async () => {
    // Arrange
    const name = uniqueName('lc-cw-dash');
    const copyName = `${name}-copy`;
    const renamedName = `${name}-renamed`;
    const body = JSON.stringify({ widgets: [{ type: 'text', properties: { markdown: 'x' } }] });
    await sendJson('/api/cloudwatch/dashboards', 'POST', { name, tags: { team: 'lc-cw' } });

    try {
      // Act
      const copied = await sendJson('/api/cloudwatch/dashboards', 'POST', { name: copyName, body });
      const taken = await sendJson(`${dashboardPath(name)}/rename`, 'POST', { newName: copyName });
      const renamed = await sendJson(`${dashboardPath(name)}/rename`, 'POST', {
        newName: renamedName,
      });
      const oldRead = await app.request(dashboardPath(name));
      const missing = await sendJson(`${dashboardPath(name)}/rename`, 'POST', { newName: name });

      // Assert
      expect(copied.status).toBe(201);
      expect(((await copied.json()) as { dashboard: DashboardDetail }).dashboard.body).toBe(body);
      expect(taken.status).toBe(409);
      expect(renamed.status).toBe(200);
      expect(((await renamed.json()) as { dashboard: DashboardDetail }).dashboard.name).toBe(
        renamedName,
      );
      expect(oldRead.status).toBe(404);
      expect(missing.status).toBe(404);
    } finally {
      for (const leftover of [name, copyName, renamedName]) {
        await app.request(dashboardPath(leftover), { method: 'DELETE' });
      }
    }
  });
});
