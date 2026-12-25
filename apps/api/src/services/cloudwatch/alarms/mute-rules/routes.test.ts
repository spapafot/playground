import { describe, expect, it, vi } from 'vitest';
import type { MuteRulesService } from './mute-rules-service.js';
import { createMuteRulesRoutes } from './routes.js';

const RULE_NAME = 'nightly backup';
const HTTP_NO_CONTENT = 204;

const ruleSettings = {
  expression: 'cron(0 2 * * MON-FRI)',
  duration: 'PT2H',
  timezone: 'Europe/Athens',
  alarmNames: ['orders-latency'],
  startDate: '2026-12-20T00:00:00Z',
};

/** The start date as the service writes the one of a stored rule. */
const STORED_DATE = '2026-12-20T00:00:00.000Z';

const createBody = { name: RULE_NAME, ...ruleSettings };

function createApp() {
  const service = {
    listMuteRules: vi.fn().mockResolvedValue([{ name: RULE_NAME }]),
    getMuteRule: vi.fn().mockResolvedValue({ name: RULE_NAME }),
    createMuteRule: vi.fn().mockResolvedValue({ name: RULE_NAME }),
    updateMuteRule: vi.fn().mockResolvedValue({ name: RULE_NAME }),
    deleteMuteRule: vi.fn().mockResolvedValue(undefined),
    listMutedAlarms: vi.fn().mockResolvedValue([]),
  };
  return { service, routes: createMuteRulesRoutes(service as unknown as MuteRulesService) };
}

async function call(
  routes: ReturnType<typeof createMuteRulesRoutes>,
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

const rulePath = `/alarm-mute-rules/${encodeURIComponent(RULE_NAME)}`;

describe('CloudWatch alarm mute rule routes', () => {
  it('should create a rule and answer 201', async () => {
    const { routes, service } = createApp();

    const response = await call(routes, '/alarm-mute-rules', 'POST', createBody);

    expect(response).toEqual({ status: 201, body: { muteRule: { name: RULE_NAME } } });
    expect(service.createMuteRule).toHaveBeenCalledWith({ ...createBody, startDate: STORED_DATE });
  });

  it.each([
    ['a six-field cron expression', { expression: 'cron(0 2 * * ? *)' }, 'expression'],
    ['an at expression with seconds', { expression: 'at(2026-12-24T18:00:00)' }, 'expression'],
    ['a date with seconds', { startDate: '2026-12-20T00:00:30Z' }, 'startDate'],
    [
      'dates on a one-time schedule',
      { expression: 'at(2026-12-24T18:00)', startDate: '2026-12-20T00:00:00Z' },
      'startDate',
    ],
  ])('should reject %s', async (_case, change, path) => {
    const { routes, service } = createApp();

    const response = await call(routes, '/alarm-mute-rules', 'POST', { ...createBody, ...change });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain(path);
    expect(service.createMuteRule).not.toHaveBeenCalled();
  });

  it('should list, read and delete rules and list the muted alarms', async () => {
    // Arrange
    const { routes, service } = createApp();

    // Act
    const list = await call(routes, '/alarm-mute-rules');
    const detail = await call(routes, rulePath);
    const deleted = await call(routes, rulePath, 'DELETE');
    const muted = await call(routes, '/muted-alarms');

    // Assert
    expect(list).toEqual({ status: 200, body: { muteRules: [{ name: RULE_NAME }] } });
    expect(detail).toEqual({ status: 200, body: { muteRule: { name: RULE_NAME } } });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(muted).toEqual({ status: 200, body: { mutedAlarms: [] } });
    expect(service.getMuteRule).toHaveBeenCalledWith(RULE_NAME);
    expect(service.deleteMuteRule).toHaveBeenCalledWith(RULE_NAME);
  });

  it('should edit a rule by the name in the path and refuse dates on a one-time schedule', async () => {
    // Arrange
    const { routes, service } = createApp();
    const settings = ruleSettings;
    const asStored = { ...settings, startDate: STORED_DATE };

    // Act
    const response = await call(routes, rulePath, 'PUT', { ...settings, loaded: settings });
    const withDates = await call(routes, rulePath, 'PUT', {
      ...settings,
      expression: 'at(2026-12-24T18:00)',
    });

    // Assert
    expect(response).toEqual({ status: 200, body: { muteRule: { name: RULE_NAME } } });
    expect(service.updateMuteRule).toHaveBeenCalledWith(RULE_NAME, asStored, asStored);
    expect(withDates.status).toBe(400);
  });
});
