import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import { expectLive, liveS3App } from '../shared/live-test-helpers.js';
import type { DashboardSettings } from './dashboard-settings.js';
import type { Dashboard, DashboardSummary } from './storage-lens-service.js';

const SETTINGS: DashboardSettings = {
  isEnabled: true,
  scope: { mode: 'exclude', buckets: ['lc-s3a-excluded'] },
  metricCategories: [
    'activity',
    'detailedStatusCodes',
    'costOptimization',
    'dataProtection',
    'performance',
  ],
  prefixAggregation: { delimiter: '/', maxDepth: 4, minStoragePercentage: 2 },
  storageLensGroups: { mode: 'exclude', names: ['lc-s3a-group'] },
  isCloudWatchPublished: true,
  metricsExport: {
    format: 'CSV',
    bucketName: 'lc-s3a-reports',
    prefix: 'lens',
    encryption: 'SSE-KMS',
    kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000',
  },
  tableExport: { encryption: 'SSE-S3' },
  expandedPrefixesExport: {
    bucket: null,
    table: { encryption: 'none' },
  },
};

describeLive('Storage Lens against the emulator', () => {
  const name = uniqueName('lc-s3a-lens');

  async function readDashboard(): Promise<Dashboard> {
    return (await expectLive<{ dashboard: Dashboard }>(200, `/storage-lens/${name}`)).dashboard;
  }

  afterAll(async () => {
    await callRoute(liveS3App, `/api/s3/storage-lens/${name}`, 'DELETE');
  });

  it('should store every setting and keep the tags on an update', async () => {
    await expectLive(201, '/storage-lens', 'POST', { name, settings: SETTINGS, tags: { a: '1' } });
    expect(await readDashboard()).toMatchObject({ name, settings: SETTINGS, tags: { a: '1' } });
    await expectLive(409, '/storage-lens', 'POST', { name, settings: SETTINGS });

    const freeSettings: DashboardSettings = {
      isEnabled: false,
      scope: { mode: 'include', buckets: ['lc-s3a-included'] },
      metricCategories: [],
      prefixAggregation: null,
      storageLensGroups: { mode: 'all', names: [] },
      isCloudWatchPublished: false,
      metricsExport: null,
      tableExport: null,
      expandedPrefixesExport: null,
    };
    await expectLive(204, `/storage-lens/${name}`, 'PUT', { settings: freeSettings });
    expect(await readDashboard()).toMatchObject({ settings: freeSettings, tags: { a: '1' } });

    const { dashboards } = await expectLive<{ dashboards: DashboardSummary[] }>(
      200,
      '/storage-lens',
    );
    expect(dashboards.find((dashboard) => dashboard.name === name)).toMatchObject({
      homeRegion: 'us-east-1',
      isEnabled: false,
    });
  });

  it('should replace the tags and delete the dashboard', async () => {
    const taggedName = uniqueName('lc-s3a-lens-tags');
    await expectLive(201, '/storage-lens', 'POST', { name: taggedName, settings: SETTINGS });

    await expectLive(204, `/storage-lens/${taggedName}/tags`, 'PUT', { tags: { b: '2' } });
    const { dashboard } = await expectLive<{ dashboard: Dashboard }>(
      200,
      `/storage-lens/${taggedName}`,
    );
    expect(dashboard.tags).toEqual({ b: '2' });
    await expectLive(204, `/storage-lens/${taggedName}/tags`, 'PUT', { tags: {} });

    await expectLive(204, `/storage-lens/${taggedName}`, 'DELETE');
    await expectLive(404, `/storage-lens/${taggedName}`);
  });
});
