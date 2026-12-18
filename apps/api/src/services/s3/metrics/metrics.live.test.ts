import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import type { MetricSeries } from '../../shared/metric-data.js';
import { putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';

const METRICS_TIMEOUT_MS = 20_000;
const HOUR_MS = 3_600_000;

describeLive('S3 bucket metrics on the emulator', () => {
  const bucket = uniqueName('lc-s3b-metrics');
  const path = `/buckets/${bucket}`;

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', { name: bucket });
  });

  afterAll(async () => {
    await removeBuckets([bucket]);
  });

  it(
    'should count requests once a filter exists',
    async () => {
      await sendS3(`${path}/metrics-filters`, 'PUT', {
        name: 'in',
        filter: { prefix: 'in/', tags: {} },
      });
      await putTextObject(bucket, 'in/a.txt', 'a');
      await putTextObject(bucket, 'out/a.txt', 'a');

      const query = `startTime=${Date.now() - HOUR_MS}&endTime=${Date.now() + HOUR_MS}&period=3600`;
      const readPuts = async () => {
        const { body } = await sendS3<{ metrics: MetricSeries[] }>(
          `${path}/metrics-filters/in/request-metrics?${query}`,
        );
        const puts = body.metrics.find((metric) => metric.id === 'putRequests')?.points ?? [];
        return puts.reduce((sum, point) => sum + point.value, 0);
      };

      await expect.poll(readPuts, { timeout: METRICS_TIMEOUT_MS }).toBe(1);

      expect((await sendS3(`${path}/metrics-filters/in`, 'DELETE')).status).toBe(204);
      expect((await sendS3(`${path}/metrics`)).body).toMatchObject({
        metricsFilters: { status: 'ok', value: [] },
      });
    },
    METRICS_TIMEOUT_MS * 2,
  );

  it('should keep a Storage Class Analysis configuration', async () => {
    const configuration = {
      name: 'logs',
      filter: { prefix: 'logs/', tags: { team: 'web' } },
      export: { bucket, prefix: 'analysis' },
    };

    await sendS3(`${path}/analytics-configurations`, 'PUT', configuration);
    await sendS3(`${path}/analytics-configurations`, 'PUT', {
      ...configuration,
      name: 'all',
      filter: {},
      export: null,
    });

    expect((await sendS3(`${path}/metrics`)).body).toMatchObject({
      analyticsConfigurations: {
        status: 'ok',
        value: expect.arrayContaining([
          configuration,
          { name: 'all', filter: { prefix: '', tags: {} }, export: null },
        ]),
      },
    });
    expect((await sendS3(`${path}/analytics-configurations/logs`, 'DELETE')).status).toBe(204);
  });
});
