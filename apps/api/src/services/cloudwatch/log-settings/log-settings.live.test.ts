import { afterAll, expect, it } from 'vitest';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const app = liveApp();
const lambda = createLiveLambdaHelpers(app);
const createdGroups: string[] = [];
const createdFunctions: string[] = [];

type Json = Record<string, unknown>;

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/cloudwatch${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Json };
}

function groupPath(name: string): string {
  return `/log-groups/${encodeURIComponent(name)}`;
}

async function createGroup(): Promise<string> {
  const name = `/lc-cw-ls/${uniqueName('group')}`;
  expect((await call('/log-groups', 'POST', { name })).status).toBe(201);
  createdGroups.push(name);
  return name;
}

const METRIC_FILTER = {
  name: 'errors',
  filterPattern: 'ERROR',
  metricNamespace: 'LcCwLogSettings',
  metricName: 'Errors',
  metricValue: '1',
  defaultValue: 0,
};

afterAll(async () => {
  for (const name of createdFunctions) await lambda.deleteLoggingFunction(name);
  for (const name of createdGroups) await call(groupPath(name), 'DELETE');
}, LAMBDA_LIVE_TEST_TIMEOUT_MS);

describeLive('CloudWatch log group settings against the emulator', () => {
  it('should create, refuse a taken name, edit, test and delete a metric filter', async () => {
    const group = await createGroup();
    const filters = `${groupPath(group)}/metric-filters`;

    expect((await call(filters, 'POST', METRIC_FILTER)).status).toBe(201);
    expect((await call(filters, 'POST', METRIC_FILTER)).status).toBe(409);
    const edited = await call(`${filters}/errors`, 'PUT', {
      ...METRIC_FILTER,
      filterPattern: 'WARN',
    });
    expect(edited.body.metricFilter).toMatchObject({ filterPattern: 'WARN', defaultValue: 0 });
    const tested = await call('/metric-filters/test', 'POST', {
      filterPattern: 'WARN',
      logEventMessages: ['WARN disk', 'INFO ok'],
    });
    expect(tested.body.matches).toEqual([
      expect.objectContaining({ eventNumber: 1, message: 'WARN disk' }),
    ]);
    expect((await call(`${filters}/errors`, 'DELETE')).status).toBe(204);
    expect((await call(`${filters}/errors`, 'GET')).status).toBe(404);
  });

  it(
    'should subscribe a Lambda function and leave no permission behind when a create fails',
    async () => {
      const group = await createGroup();
      const functionName = uniqueName('lc-cw-ls-fn');
      const functionArn = await lambda.createLoggingFunction(functionName);
      createdFunctions.push(functionName);
      const filters = `${groupPath(group)}/subscription-filters`;
      const destination = { type: 'lambda', functionArn };

      const refused = await call(filters, 'POST', {
        name: 'broken',
        filterPattern: '{ $.level = ',
        destination,
      });
      expect(refused.status).toBe(400);
      expect(await lambda.functionStatementIds(functionName).catch(() => [])).toEqual([]);

      const created = await call(filters, 'POST', { name: 'ship', filterPattern: '', destination });
      expect(created.status).toBe(201);
      expect(created.body.subscriptionFilter).toMatchObject({
        destinationArn: functionArn,
        destinationType: 'Lambda',
        distribution: 'ByLogStream',
      });
      expect(await lambda.functionStatementIds(functionName)).toHaveLength(1);
      expect((await call(`${filters}/ship`, 'DELETE')).status).toBe(204);
      expect((await call(filters)).body.subscriptionFilters).toEqual([]);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should save, read and delete a data protection policy', async () => {
    const group = await createGroup();
    const audit = await createGroup();
    const path = `${groupPath(group)}/data-protection-policy`;

    const saved = await call(path, 'PUT', {
      dataIdentifiers: ['EmailAddress'],
      auditLogGroupName: audit,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.policy).toMatchObject({
      dataIdentifiers: ['EmailAddress'],
      auditLogGroupName: audit,
    });
    expect((await call(path, 'DELETE')).status).toBe(204);
    expect((await call(path)).body.policy).toBeNull();
  });

  it('should index fields, add a transformer and read them back', async () => {
    const group = await createGroup();

    expect(
      (await call(`${groupPath(group)}/index-policy`, 'PUT', { fields: ['requestId'] })).status,
    ).toBe(204);
    const indexes = await call(`${groupPath(group)}/field-indexes`);
    expect(indexes.body.indexPolicy).toMatchObject({ fields: ['requestId'] });
    expect((await call(`${groupPath(group)}/index-policy`, 'DELETE')).status).toBe(204);
    expect((await call(`${groupPath(group)}/index-policy`, 'DELETE')).status).toBe(404);

    const processors = [{ parseJSON: {} }];
    expect((await call(`${groupPath(group)}/transformer`, 'PUT', { processors })).status).toBe(204);
    expect((await call(`${groupPath(group)}/transformer`)).body.transformer).toMatchObject({
      processors,
    });
    const tested = await call('/transformers/test', 'POST', {
      processors,
      logEventMessages: ['{"level":"error"}'],
    });
    expect(tested.body.transformedLogs).toEqual([
      expect.objectContaining({ eventNumber: 1, transformedMessage: expect.any(String) }),
    ]);
    expect((await call(`${groupPath(group)}/transformer`, 'DELETE')).status).toBe(204);
    expect((await call(`${groupPath(group)}/transformer`)).body.transformer).toBeNull();
  });

  it('should create, pause and delete an anomaly detector and count it on the list', async () => {
    const group = await createGroup();

    const created = await call('/anomaly-detectors', 'POST', {
      name: uniqueName('lc-cw-ls-detector'),
      logGroupName: group,
      evaluationFrequency: 'FIVE_MIN',
    });
    expect(created.status).toBe(201);
    const detector = created.body.anomalyDetector as { arn: string; logGroupNames: string[] };
    expect(detector.logGroupNames).toEqual([group]);
    const summaries = (await call('/log-group-settings')).body.logGroupSettings as Json[];
    expect(summaries.find((summary) => summary.name === group)).toMatchObject({
      anomalyDetectorCount: 1,
      subscriptionFilterCount: 0,
    });

    const detectorPath = `/anomaly-detectors/${encodeURIComponent(detector.arn)}`;
    const paused = await call(detectorPath, 'PUT', {
      enabled: false,
      evaluationFrequency: 'ONE_HOUR',
    });
    expect(paused.status).toBe(204);
    const listed = (await call(`${groupPath(group)}/anomaly-detectors`)).body
      .anomalyDetectors as Json[];
    expect(listed[0]).toMatchObject({ evaluationFrequency: 'ONE_HOUR' });
    expect((await call(detectorPath, 'DELETE')).status).toBe(204);
    expect((await call(`${groupPath(group)}/anomaly-detectors`)).body.anomalyDetectors).toEqual([]);
  });

  it('should create, disable, report on and delete a Contributor Insights rule', async () => {
    const group = await createGroup();
    const name = uniqueName('lc-cw-ls-rule');

    const created = await call('/contributor-insights-rules', 'POST', {
      name,
      logGroupNames: [group],
      logFormat: 'JSON',
      keys: ['$.user'],
      aggregateOn: 'Count',
      filters: [{ match: '$.status', operator: 'In', values: ['500'] }],
      enabled: true,
    });
    expect(created.status).toBe(201);
    expect(created.body.rule).toMatchObject({ name, enabled: true, keys: ['$.user'] });
    const rulePath = `/contributor-insights-rules/${encodeURIComponent(name)}`;
    expect((await call(`${rulePath}/state`, 'PUT', { enabled: false })).status).toBe(204);
    const rules = (await call(`${groupPath(group)}/contributor-insights-rules`)).body
      .rules as Json[];
    expect(rules).toEqual([expect.objectContaining({ name, enabled: false })]);
    const endTime = Date.now();
    const report = await call(
      `${rulePath}/report?startTime=${endTime - 3_600_000}&endTime=${endTime}&period=300`,
    );
    expect(report.status).toBe(200);
    expect((await call(rulePath, 'DELETE')).status).toBe(204);
    expect((await call(rulePath, 'DELETE')).status).toBe(404);
  });

  it('should describe a group’s settings and answer not found for a missing group', async () => {
    const group = await createGroup();

    const settings = await call(`${groupPath(group)}/settings`);
    expect(settings.body.settings).toMatchObject({
      name: group,
      hasTransformer: false,
      customFieldIndexCount: 0,
      syslogIngestion: false,
    });
    expect((await call('/log-data-sources')).status).toBe(200);
    expect((await call(`${groupPath(`${group}-missing`)}/data-protection-policy`)).status).toBe(
      404,
    );
  });
});
