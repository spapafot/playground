import { describe, expect, it, vi } from 'vitest';
import type { AlarmsService } from './alarms-service.js';
import { createAlarmsRoutes } from './routes.js';

const ALARM_NAME = 'orders/latency high';
const HTTP_NO_CONTENT = 204;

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

function createApp() {
  const service = {
    listAlarms: vi.fn().mockResolvedValue([{ name: ALARM_NAME }]),
    getAlarm: vi.fn().mockResolvedValue({ name: ALARM_NAME }),
    createAlarm: vi.fn().mockResolvedValue({ name: ALARM_NAME }),
    deleteAlarm: vi.fn().mockResolvedValue(undefined),
    setActionsEnabled: vi.fn().mockResolvedValue(undefined),
    getAlarmHistory: vi.fn().mockResolvedValue([]),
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

  it.each([
    ['more datapoints than periods', { datapointsToAlarm: 2 }, 'datapointsToAlarm'],
    ['a period the emulator rejects', { period: 45 }, 'period'],
    ['an anomaly band operator', { comparisonOperator: 'LessThanLowerThreshold' }, 'comparison'],
    ['an action that is not an ARN', { okActions: ['alerts'] }, 'okActions'],
  ])('should reject %s', async (_case, change, path) => {
    const { routes, service } = createApp();

    const response = await call(routes, '/alarms', 'POST', { ...createBody, ...change });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain(path);
    expect(service.createAlarm).not.toHaveBeenCalled();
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
});
