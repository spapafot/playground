import { describe, expect, it, vi } from 'vitest';
import type { AlarmsService } from './alarms-service.js';
import { createAlarmsRoutes } from './routes.js';

const ALARM_NAME = 'orders/latency high';
const HTTP_NO_CONTENT = 204;
const COMPOSITE_NAME = 'checkout health';

const compositeBody = {
  name: COMPOSITE_NAME,
  alarmRule: `ALARM("${ALARM_NAME}")`,
  alarmActions: [],
  okActions: [],
  insufficientDataActions: [],
  actionsSuppressor: ALARM_NAME,
  actionsSuppressorWaitPeriod: 120,
  actionsSuppressorExtensionPeriod: 60,
};

const createBody = {
  name: ALARM_NAME,
  namespace: 'Playground/orders',
  metricName: 'Latency',
  dimensions: [],
  statistic: 'Average',
  period: 300,
  evaluationPeriods: 1,
  datapointsToAlarm: 1,
  threshold: 10,
  comparisonOperator: 'GreaterThanThreshold',
  treatMissingData: 'missing',
  alarmActions: ['arn:aws:sns:us-east-1:000000000000:alerts'],
  okActions: [],
  insufficientDataActions: [],
};

const LOG_ALARM_NAME = 'orders errors';
const logAlarmSettings = {
  queryString: 'fields @message | filter @message like /ERROR/',
  logGroupNames: ['/orders/api'],
  role: { newRoleName: 'CloudWatchLogAlarmRole_ab12' },
  scheduleExpression: 'rate(5 minutes)',
  startTimeOffset: 300,
  endTimeOffset: 0,
  aggregationExpression: 'count(*)',
  queryResultsToEvaluate: 2,
  queryResultsToAlarm: 1,
  threshold: 1,
  comparisonOperator: 'GreaterThanThreshold',
  treatMissingData: 'missing',
  alarmActions: [],
  okActions: [],
  insufficientDataActions: [],
};

function mathMetric(id: string) {
  return {
    id,
    namespace: 'Playground/orders',
    metricName: 'Errors',
    dimensions: [],
    statistic: 'Sum',
  };
}

function createApp() {
  const service = {
    listAlarms: vi.fn().mockResolvedValue([{ name: ALARM_NAME }]),
    getAlarm: vi.fn().mockResolvedValue({ name: ALARM_NAME }),
    createAlarm: vi.fn().mockResolvedValue({ name: ALARM_NAME }),
    deleteAlarm: vi.fn().mockResolvedValue(undefined),
    setActionsEnabled: vi.fn().mockResolvedValue(undefined),
    getAlarmHistory: vi.fn().mockResolvedValue([]),
    updateAlarm: vi.fn().mockResolvedValue({ name: ALARM_NAME }),
    createCompositeAlarm: vi.fn().mockResolvedValue({ name: COMPOSITE_NAME }),
    updateCompositeAlarm: vi.fn().mockResolvedValue({ name: COMPOSITE_NAME }),
    getTags: vi.fn().mockResolvedValue({ team: 'orders' }),
    setTags: vi.fn().mockResolvedValue(undefined),
    getChildren: vi.fn().mockResolvedValue([{ name: ALARM_NAME }]),
    getParents: vi.fn().mockResolvedValue([{ name: COMPOSITE_NAME }]),
    createLogAlarm: vi.fn().mockResolvedValue({ name: LOG_ALARM_NAME }),
    updateLogAlarm: vi.fn().mockResolvedValue({ name: LOG_ALARM_NAME }),
    createQueryAlarm: vi.fn().mockResolvedValue({ name: ALARM_NAME }),
    updateQueryAlarm: vi.fn().mockResolvedValue({ name: ALARM_NAME }),
    getContributors: vi.fn().mockResolvedValue([]),
  };
  return { service, routes: createAlarmsRoutes(service as unknown as AlarmsService) };
}

async function call(
  routes: ReturnType<typeof createAlarmsRoutes>,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody };
}

const alarmPath = `/alarms/${encodeURIComponent(ALARM_NAME)}`;

describe('CloudWatch alarms routes', () => {
  it('should list alarms filtered by state', async () => {
    const { routes, service } = createApp();

    const response = await call(routes, '/alarms?state=OK');

    expect(response).toEqual({ status: 200, body: { alarms: [{ name: ALARM_NAME }] } });
    expect(service.listAlarms).toHaveBeenCalledWith('OK');
  });

  it('should reject an unknown state', async () => {
    const { routes } = createApp();

    expect((await call(routes, '/alarms?state=BROKEN')).status).toBe(400);
  });

  it('should create an alarm and answer 201', async () => {
    const { routes, service } = createApp();

    const response = await call(routes, '/alarms', 'POST', createBody);

    expect(response).toEqual({ status: 201, body: { alarm: { name: ALARM_NAME } } });
    expect(service.createAlarm).toHaveBeenCalledWith(createBody);
  });

  it('should create an anomaly detection alarm with its band width', async () => {
    const { routes, service } = createApp();
    const anomalyBody = {
      ...createBody,
      threshold: undefined,
      comparisonOperator: 'GreaterThanUpperThreshold',
      anomalyBandWidth: 1.5,
    };

    const response = await call(routes, '/alarms', 'POST', anomalyBody);

    expect(response.status).toBe(201);
    expect(service.createAlarm).toHaveBeenCalledWith(
      expect.objectContaining({
        comparisonOperator: 'GreaterThanUpperThreshold',
        anomalyBandWidth: 1.5,
      }),
    );
  });

  it.each([
    ['more datapoints than periods', { datapointsToAlarm: 2 }, 'datapointsToAlarm'],
    ['a period the emulator rejects', { period: 45 }, 'period'],
    [
      'a band operator with a threshold',
      { comparisonOperator: 'LessThanLowerThreshold' },
      'threshold',
    ],
    [
      'a static operator with a band width',
      { threshold: undefined, anomalyBandWidth: 2 },
      'threshold',
    ],
    [
      'a band width of 0',
      { comparisonOperator: 'LessThanLowerThreshold', threshold: undefined, anomalyBandWidth: 0 },
      'anomalyBandWidth',
    ],
    [
      'an operator alarms do not take',
      { comparisonOperator: 'GreaterThanUpper' },
      'comparisonOperator',
    ],
    ['an action that is not an ARN', { okActions: ['alerts'] }, 'okActions'],
  ])('should reject %s', async (_case, change, path) => {
    const { routes, service } = createApp();

    const response = await call(routes, '/alarms', 'POST', { ...createBody, ...change });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain(path);
    expect(service.createAlarm).not.toHaveBeenCalled();
  });

  it.each([
    [
      'math with an anomaly detection operator',
      {
        threshold: undefined,
        comparisonOperator: 'GreaterThanUpperThreshold',
        anomalyBandWidth: 2,
        math: { expression: 'm1 * 2', metrics: [mathMetric('m1')] },
      },
    ],
    [
      'math metrics with one ID twice',
      { math: { expression: 'm1', metrics: [mathMetric('m1'), mathMetric('m1')] } },
    ],
    ['a math metric named e1', { math: { expression: 'e1', metrics: [mathMetric('e1')] } }],
    ['a warm-up over 2,880 minutes', { warmUp: { minutes: 2881, waitForFullPeriod: false } }],
  ])('should reject %s', async (_case, changes) => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const response = await call(routes, '/alarms', 'POST', { ...createBody, ...changes });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createAlarm).not.toHaveBeenCalled();
  });

  it('should create a math alarm with a wall clock window and a warm-up', async () => {
    // Arrange
    const { routes, service } = createApp();
    const settings = {
      math: { expression: 'm1 + m2', metrics: [mathMetric('m1'), mathMetric('m2')] },
      wallClockWindow: { timezone: 'Europe/Athens' },
      warmUp: { minutes: 30, waitForFullPeriod: true },
    };

    // Act
    const response = await call(routes, '/alarms', 'POST', { ...createBody, ...settings });

    // Assert
    expect(response.status).toBe(201);
    expect(service.createAlarm).toHaveBeenCalledWith(expect.objectContaining(settings));
  });

  describe('Metrics Insights query alarms', () => {
    const queryBody = {
      query: 'SELECT SUM(Errors) FROM "Playground/orders" GROUP BY Api',
      period: 60,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      threshold: 5,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      alarmActions: [],
      okActions: [],
      insufficientDataActions: [],
    };

    it('should create and edit an alarm on a query', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const created = await call(routes, '/query-alarms', 'POST', {
        ...queryBody,
        name: ALARM_NAME,
      });
      const updated = await call(routes, `/query-alarms/${encodeURIComponent(ALARM_NAME)}`, 'PUT', {
        ...queryBody,
        label: 'Errors',
        loaded: queryBody,
      });

      // Assert
      expect(created.status).toBe(201);
      expect(updated.status).toBe(200);
      expect(service.updateQueryAlarm).toHaveBeenCalledWith(
        ALARM_NAME,
        { ...queryBody, label: 'Errors' },
        queryBody,
      );
    });

    it.each([
      ['a query that is not a SELECT', { query: 'm1 * 2' }],
      ['an anomaly detection operator', { comparisonOperator: 'GreaterThanUpperThreshold' }],
      ['no threshold', { threshold: undefined }],
      ['a period of 45 seconds', { period: 45 }],
      ['more datapoints than periods', { datapointsToAlarm: 2 }],
    ])('should refuse %s', async (_case, changes) => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, '/query-alarms', 'POST', {
        ...queryBody,
        name: ALARM_NAME,
        ...changes,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(service.createQueryAlarm).not.toHaveBeenCalled();
    });

    it('should list the contributors of an alarm', async () => {
      // Arrange
      const { routes } = createApp();

      // Act
      const response = await call(routes, `${alarmPath}/contributors`);

      // Assert
      expect(response).toEqual({ status: 200, body: { contributors: [] } });
    });
  });

  it('should read, delete and change an alarm by its decoded name', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const detail = await call(routes, alarmPath);
    const deleted = await call(routes, alarmPath, 'DELETE');
    const actions = await call(routes, `${alarmPath}/actions-enabled`, 'PUT', { enabled: false });
    const history = await call(routes, `${alarmPath}/history`);

    // Assert
    expect(detail).toEqual({ status: 200, body: { alarm: { name: ALARM_NAME } } });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(actions.status).toBe(HTTP_NO_CONTENT);
    expect(history).toEqual({ status: 200, body: { items: [] } });
    expect(service.getAlarm).toHaveBeenCalledWith(ALARM_NAME);
    expect(service.deleteAlarm).toHaveBeenCalledWith(ALARM_NAME);
    expect(service.setActionsEnabled).toHaveBeenCalledWith(ALARM_NAME, false);
    expect(service.getAlarmHistory).toHaveBeenCalledWith(ALARM_NAME);
  });

  it('should edit a metric alarm with every setting but its name', async () => {
    // Arrange
    const { routes, service } = createApp();
    const settings: Partial<typeof createBody> = { ...createBody };
    delete settings.name;

    // Act
    const response = await call(routes, alarmPath, 'PUT', { ...settings, loaded: settings });

    // Assert
    expect(response).toEqual({ status: 200, body: { alarm: { name: ALARM_NAME } } });
    expect(service.updateAlarm).toHaveBeenCalledWith(ALARM_NAME, settings, settings);
  });

  it('should create and edit a composite alarm', async () => {
    // Arrange
    const { routes, service } = createApp();
    const settings: Partial<typeof compositeBody> = { ...compositeBody };
    delete settings.name;
    const compositePath = `/composite-alarms/${encodeURIComponent(COMPOSITE_NAME)}`;

    // Act
    const created = await call(routes, '/composite-alarms', 'POST', compositeBody);
    const edited = await call(routes, compositePath, 'PUT', { ...settings, loaded: settings });

    // Assert
    expect(created.status).toBe(201);
    expect(edited.status).toBe(200);
    expect(service.createCompositeAlarm).toHaveBeenCalledWith(compositeBody);
    expect(service.updateCompositeAlarm).toHaveBeenCalledWith(COMPOSITE_NAME, settings, settings);
  });

  it.each([
    ['an empty rule', { alarmRule: '  ' }, 'alarmRule'],
    ['a suppressor without periods', { actionsSuppressorWaitPeriod: undefined }, 'WaitPeriod'],
  ])('should reject a composite alarm with %s', async (_case, change, path) => {
    const { routes, service } = createApp();

    const response = await call(routes, '/composite-alarms', 'POST', {
      ...compositeBody,
      ...change,
    });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain(path);
    expect(service.createCompositeAlarm).not.toHaveBeenCalled();
  });

  it('should read and replace the tags and list the children', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const tags = await call(routes, `${alarmPath}/tags`);
    const saved = await call(routes, `${alarmPath}/tags`, 'PUT', {
      tags: { team: 'checkout' },
      loaded: { team: 'orders', 'aws:cloudformation:stack-name': 'shop' },
    });
    const children = await call(routes, `${alarmPath}/children`);

    // Assert
    expect(tags).toEqual({ status: 200, body: { tags: { team: 'orders' } } });
    expect(saved.status).toBe(HTTP_NO_CONTENT);
    expect(service.setTags).toHaveBeenCalledWith(ALARM_NAME, {
      tags: { team: 'checkout' },
      loaded: { team: 'orders', 'aws:cloudformation:stack-name': 'shop' },
    });
    expect(children).toEqual({ status: 200, body: { alarms: [{ name: ALARM_NAME }] } });
  });

  it('should list the composite alarms whose rules use the alarm', async () => {
    const { routes, service } = createApp();

    const parents = await call(routes, `${alarmPath}/parents`);

    expect(parents).toEqual({ status: 200, body: { alarms: [{ name: COMPOSITE_NAME }] } });
    expect(service.getParents).toHaveBeenCalledWith(ALARM_NAME);
  });

  it('should create and edit a log alarm', async () => {
    // Arrange
    const { routes, service } = createApp();
    const logAlarmPath = `/log-alarms/${encodeURIComponent(LOG_ALARM_NAME)}`;
    // Made elsewhere with a query that Playground does not take
    const loaded = {
      ...logAlarmSettings,
      queryString: 'fields @message | stats count(*)',
      role: { roleArn: 'arn:aws:iam::000000000000:role/log-alarms' },
    };

    // Act
    const created = await call(routes, '/log-alarms', 'POST', {
      name: LOG_ALARM_NAME,
      ...logAlarmSettings,
      tags: { team: 'orders' },
    });
    const edited = await call(routes, logAlarmPath, 'PUT', {
      ...logAlarmSettings,
      role: { roleArn: 'arn:aws:iam::000000000000:role/log-alarms' },
      scheduleExpression: 'cron(0/5 * * * ?)',
      loaded,
    });

    // Assert
    expect(created).toEqual({ status: 201, body: { alarm: { name: LOG_ALARM_NAME } } });
    expect(service.createLogAlarm).toHaveBeenCalledWith({
      name: LOG_ALARM_NAME,
      ...logAlarmSettings,
      tags: { team: 'orders' },
    });
    expect(edited.status).toBe(200);
    expect(service.updateLogAlarm).toHaveBeenCalledWith(
      LOG_ALARM_NAME,
      expect.objectContaining({ scheduleExpression: 'cron(0/5 * * * ?)' }),
      loaded,
    );
  });

  it('should save a log alarm whose stored query it would refuse as a new one', async () => {
    // Arrange
    const { routes, service } = createApp();
    const loaded = {
      ...logAlarmSettings,
      queryString: 'fields @message | stats count(*)',
      role: { roleArn: 'arn:aws:iam::000000000000:role/log-alarms' },
    };

    // Act
    const edited = await call(routes, `/log-alarms/${encodeURIComponent(LOG_ALARM_NAME)}`, 'PUT', {
      ...loaded,
      threshold: 99,
      loaded,
    });

    // Assert
    expect(edited.status).toBe(200);
    expect(service.updateLogAlarm).toHaveBeenCalledWith(
      LOG_ALARM_NAME,
      { ...loaded, threshold: 99 },
      loaded,
    );
  });

  it.each([
    ['a query with its own stats', { queryString: 'fields x | stats count(*) as errors' }],
    ['no log group', { logGroupNames: [] }],
    ['a schedule that is no rate', { scheduleExpression: 'every 5 minutes' }],
    ['more results to alarm than evaluated', { queryResultsToAlarm: 3 }],
    ['a time range that ends before it starts', { endTimeOffset: 300 }],
    ['a role name with spaces', { role: { newRoleName: 'my role' } }],
    ['an operator for anomaly bands', { comparisonOperator: 'GreaterThanUpperThreshold' }],
  ])('should refuse a log alarm with %s', async (_case, change) => {
    const { routes, service } = createApp();

    const response = await call(routes, '/log-alarms', 'POST', {
      name: LOG_ALARM_NAME,
      ...logAlarmSettings,
      ...change,
    });

    expect(response.status).toBe(400);
    expect(service.createLogAlarm).not.toHaveBeenCalled();
  });
});
