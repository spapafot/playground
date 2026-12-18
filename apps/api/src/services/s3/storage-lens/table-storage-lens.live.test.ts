import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import { expectLive, liveS3App } from '../shared/live-test-helpers.js';
import type { TableDashboardSettings } from './table-dashboard-settings.js';
import type { DashboardSummary } from './storage-lens-service.js';
import type { TableDashboard } from './table-storage-lens-service.js';

const SETTINGS: TableDashboardSettings = {
  isEnabled: true,
  scope: { mode: 'include', tableBuckets: ['lc-s3a-tables'] },
  metricCategories: ['storage', 'activity', 'maintenance'],
  isCloudWatchPublished: true,
  metricsExport: {
    format: 'CSV',
    bucketName: 'lc-s3a-reports',
    prefix: 'lens',
    encryption: 'SSE-KMS',
    kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000',
  },
  tableExport: { encryption: 'SSE-S3' },
};
const BASIC_SETTINGS: TableDashboardSettings = {
  isEnabled: false,
  scope: { mode: 'exclude', tableBuckets: ['lc-s3a-excluded'] },
  metricCategories: [],
  isCloudWatchPublished: false,
  metricsExport: null,
  tableExport: null,
};

describeLive('S3 Storage Lens for Tables against the emulator', () => {
  const name = uniqueName('lc-s3a-lens-tables');
  const taggedName = uniqueName('lc-s3a-lens-tables-tags');

  async function readDashboard(dashboardName: string): Promise<TableDashboard> {
    const path = `/storage-lens-tables/${dashboardName}`;
    return (await expectLive<{ dashboard: TableDashboard }>(200, path)).dashboard;
  }

  afterAll(async () => {
    for (const dashboardName of [name, taggedName]) {
      await callRoute(liveS3App, `/api/s3/storage-lens-tables/${dashboardName}`, 'DELETE');
    }
  });

  it('should store every setting and keep the tags on an update', async () => {
    await expectLive(201, '/storage-lens-tables', 'POST', {
      name,
      settings: SETTINGS,
      tags: { a: '1' },
    });
    expect(await readDashboard(name)).toMatchObject({ name, settings: SETTINGS, tags: { a: '1' } });
    await expectLive(409, '/storage-lens-tables', 'POST', { name, settings: SETTINGS });

    await expectLive(204, `/storage-lens-tables/${name}`, 'PUT', { settings: BASIC_SETTINGS });
    expect(await readDashboard(name)).toMatchObject({
      settings: BASIC_SETTINGS,
      tags: { a: '1' },
    });

    const { dashboards } = await expectLive<{ dashboards: DashboardSummary[] }>(
      200,
      '/storage-lens-tables',
    );
    expect(dashboards.find((dashboard) => dashboard.name === name)).toMatchObject({
      arn: `arn:aws:s3tables:us-east-1:000000000000:storage-lens/${name}`,
      homeRegion: 'us-east-1',
      isEnabled: false,
    });
  });

  it('should replace the tags and delete the dashboard', async () => {
    await expectLive(201, '/storage-lens-tables', 'POST', {
      name: taggedName,
      settings: BASIC_SETTINGS,
      tags: { a: '1' },
    });

    await expectLive(204, `/storage-lens-tables/${taggedName}/tags`, 'PUT', {
      tags: { b: '2' },
    });
    expect((await readDashboard(taggedName)).tags).toEqual({ b: '2' });

    await expectLive(204, `/storage-lens-tables/${taggedName}`, 'DELETE');
    await expectLive(404, `/storage-lens-tables/${taggedName}`);
  });
});
