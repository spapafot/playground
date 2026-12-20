import { CloudWatchClient, PutMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import { COMBINED_INSIGHTS_MESSAGE } from './metric-data-requests.js';
import type { MetricDataSeries, MetricSeries, MetricSummary } from './metrics-service.js';

const MS_PER_MINUTE = 60_000;
const HOUR_MS = 3_600_000;

const app = liveApp();
const lambda = createLiveLambdaHelpers(app);
/** The service CloudWatch invokes Lambda data sources as. */
const DATA_SOURCE_PRINCIPAL = 'lambda.datasource.cloudwatch.amazonaws.com';

// Datapoints are written straight to the emulator, as an application would; Playground only reads
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'cloudwatch-metrics-live-seed',
  (baseConfig) => new CloudWatchClient(baseConfig),
);

describeLive('CloudWatch metrics against the emulator', () => {
  it('should list a custom metric and graph its datapoints oldest first', async () => {
    // Arrange: one datapoint in each of the last three minutes
    const namespace = `Playground/${uniqueName('lc-cw')}`;
    const dimensions = [{ name: 'Api', value: 'orders' }];
    const now = Date.now();
    await getSeedClient().send(
      new PutMetricDataCommand({
        Namespace: namespace,
        MetricData: [3, 2, 1].map((minutesAgo) => ({
          MetricName: 'Latency',
          Unit: 'Milliseconds',
          Value: minutesAgo * 10,
          Timestamp: new Date(now - minutesAgo * MS_PER_MINUTE),
          Dimensions: [{ Name: 'Api', Value: 'orders' }],
        })),
      }),
    );

    // Act
    const listResponse = await app.request(
      `/api/cloudwatch/metrics?namespace=${encodeURIComponent(namespace)}`,
    );
    const dataResponse = await app.request('/api/cloudwatch/metric-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTime: new Date(now - HOUR_MS).toISOString(),
        endTime: new Date(now + MS_PER_MINUTE).toISOString(),
        queries: [
          { id: 'm0', namespace, metricName: 'Latency', dimensions, stat: 'Maximum', period: 60 },
          { id: 'm1', namespace, metricName: 'Missing', dimensions, stat: 'Sum', period: 60 },
        ],
      }),
    });

    // Assert
    expect(listResponse.status).toBe(200);
    const { metrics } = (await listResponse.json()) as { metrics: MetricSummary[] };
    expect(metrics).toEqual([{ namespace, metricName: 'Latency', dimensions }]);
    expect(dataResponse.status).toBe(200);
    const { results } = (await dataResponse.json()) as { results: MetricSeries[] };
    expect(results.map((series) => series.id)).toEqual(['m0', 'm1']);
    expect(results[0]?.label).toBe('Latency');
    expect(results[0]?.points.map((point) => point.value)).toEqual([30, 20, 10]);
    expect(results[1]?.points).toEqual([]);
  });

  it('should graph several Metrics Insights queries, as an Explorer split sends them', async () => {
    // Arrange: one datapoint for each of two APIs
    const namespace = `Playground/${uniqueName('lc-cw-fa')}`;
    const now = Date.now();
    await getSeedClient().send(
      new PutMetricDataCommand({
        Namespace: namespace,
        MetricData: [
          { api: 'orders', value: 5 },
          { api: 'users', value: 7 },
        ].map(({ api, value }) => ({
          MetricName: 'Latency',
          Value: value,
          Timestamp: new Date(now - MS_PER_MINUTE),
          Dimensions: [{ Name: 'Api', Value: api }],
        })),
      }),
    );
    const select = (api: string) =>
      `SELECT AVG(Latency) FROM SCHEMA("${namespace}", Api) WHERE Api = '${api}'`;

    // Act
    const response = await app.request('/api/cloudwatch/metric-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTime: new Date(now - HOUR_MS).toISOString(),
        endTime: new Date(now + MS_PER_MINUTE).toISOString(),
        queries: [
          { id: 'split0', expression: select('orders'), period: 60 },
          { id: 'split1', expression: select('users'), period: 60 },
          { id: 'e1', expression: 'split1 * 2', label: 'Double' },
          { id: 'e2', expression: 'split0 + split1', label: 'Both' },
        ],
      }),
    });

    // Assert
    expect(response.status).toBe(200);
    const { results } = (await response.json()) as { results: MetricDataSeries[] };
    expect(results.map(({ id, points }) => ({ id, values: points.map((p) => p.value) }))).toEqual([
      { id: 'split0', values: [5] },
      { id: 'split1', values: [7] },
      { id: 'e1', values: [14] },
      { id: 'e2', values: [] },
    ]);
    expect(results[3]?.messages).toEqual([COMBINED_INSIGHTS_MESSAGE]);
  });

  it('should pass the emulator period rule on as a validation error', async () => {
    const response = await app.request('/api/cloudwatch/metric-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTime: new Date(Date.now() - HOUR_MS).toISOString(),
        endTime: new Date().toISOString(),
        queries: [
          { id: 'm0', namespace: 'A', metricName: 'B', dimensions: [], stat: 'Sum', period: 7 },
        ],
      }),
    });

    expect(response.status).toBe(400);
  });

  const createdFunctions: string[] = [];
  afterAll(async () => {
    for (const name of createdFunctions) await lambda.deleteLoggingFunction(name);
  });

  async function queryDataSource(functionName: string): Promise<MetricDataSeries[]> {
    const response = await app.request('/api/cloudwatch/metric-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTime: new Date(Date.now() - HOUR_MS).toISOString(),
        endTime: new Date().toISOString(),
        queries: [{ id: 'q1', expression: `LAMBDA('${functionName}', 'orders', 5)`, period: 300 }],
      }),
    });
    expect(response.status).toBe(200);
    return ((await response.json()) as { results: MetricDataSeries[] }).results;
  }

  it(
    'should graph a Lambda data source once its policy lets CloudWatch invoke it',
    async () => {
      // Arrange
      const functionName = uniqueName('lc-cw-cm');
      createdFunctions.push(functionName);
      await lambda.createLoggingFunction(functionName);
      const denied = await queryDataSource(functionName);

      // Act: the statement the Multi source query tab adds through the Lambda routes
      const allowResponse = await app.request(
        `/api/lambda/functions/${encodeURIComponent(functionName)}/policy/statements`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            statementId: 'playground-cloudwatch-data-source',
            principal: DATA_SOURCE_PRINCIPAL,
            action: 'lambda:InvokeFunction',
          }),
        },
      );
      const allowed = await queryDataSource(functionName);

      // Assert
      expect(denied).toHaveLength(1);
      expect(denied[0]?.messages?.[0]).toMatch(/Access denied/);
      expect(allowResponse.status).toBe(201);
      expect(allowed[0]).toMatchObject({ id: 'q1', points: [] });
      expect(allowed[0]?.messages).toBeUndefined();
      const event = '"EventType":"GetMetricData"';
      expect(await lambda.waitForLogMessage(functionName, event)).toBe(true);
      expect(await lambda.waitForLogMessage(functionName, '"Arguments":["orders",5]')).toBe(true);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );
});
