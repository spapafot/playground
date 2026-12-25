import { afterAll, beforeAll, expect, it } from 'vitest';
import type { MetricSeries } from '../../cloudwatch/metrics/metrics-service.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AlarmSummary } from './alarms-service.js';
import type { ContactMethodSummary } from './contact-methods-service.js';
import { INSTANCE_METRIC_NAMES } from './instance-metrics-service.js';

const NAME_PREFIX = 'lc-ls-mon';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const instanceName = uniqueName(`${NAME_PREFIX}-web`);
const created = { alarms: [] as string[], contactProtocols: [] as string[] };

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  expect(response.status, path).toBe(200);
  return (await response.json()) as Body;
}

async function alarmState(name: string): Promise<string | undefined> {
  const { alarms } = await readJson<{ alarms: AlarmSummary[] }>(`/alarms?resource=${instanceName}`);
  return alarms.find((alarm) => alarm.name === name)?.state;
}

describeLive('Lightsail monitoring against the emulator', () => {
  beforeAll(async () => {
    const response = await send('/instances', 'POST', {
      instanceNames: [instanceName],
      availabilityZone: 'us-east-1a',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'nano_3_0',
    });
    expect(response.status, await response.text()).toBe(201);
    const deadline = Date.now() + STATE_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const { instance } = await readJson<{ instance: { state: string } }>(
        `/instances/${instanceName}`,
      );
      if (instance.state === 'running') break;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  });

  afterAll(async () => {
    for (const name of created.alarms) await send(`/alarms/${name}`, 'DELETE');
    for (const protocol of created.contactProtocols) {
      await send(`/contact-methods/${protocol}`, 'DELETE');
    }
    await send(`/instances/${instanceName}`, 'DELETE');
  });

  it('should answer one zero-valued point for every instance metric', async () => {
    // Act
    const answers = await Promise.all(
      INSTANCE_METRIC_NAMES.map((metric) =>
        readJson<{ metrics: MetricSeries[] }>(
          `/instances/${instanceName}/metrics?metric=${metric}&range=3h`,
        ),
      ),
    );

    // Assert
    expect(answers.map(({ metrics }) => [metrics[0]?.id, metrics[0]?.points.length])).toEqual(
      INSTANCE_METRIC_NAMES.map((metric) => [metric, 1]),
    );
    expect(answers.every(({ metrics }) => metrics[0]?.points[0]?.value === 0)).toBe(true);
  });

  it('should put an alarm that stays insufficient data until it is tested', async () => {
    // Arrange
    const alarmName = uniqueName(`${NAME_PREFIX}-cpu`);

    // Act
    const putResponse = await send('/alarms', 'POST', {
      alarmName,
      metricName: 'CPUUtilization',
      monitoredResourceName: instanceName,
      comparisonOperator: 'GreaterThanOrEqualToThreshold',
      threshold: 80,
      evaluationPeriods: 2,
      datapointsToAlarm: 1,
      treatMissingData: 'notBreaching',
      notificationTriggers: ['ALARM'],
    });
    created.alarms.push(alarmName);
    const alarm = ((await putResponse.json()) as { alarm: AlarmSummary }).alarm;
    const tested = await send(`/alarms/${alarmName}/test`, 'POST', { state: 'ALARM' });
    const inAlarm = await alarmState(alarmName);
    await send(`/alarms/${alarmName}/test`, 'POST', { state: 'OK' });
    const backToOk = await alarmState(alarmName);
    const sameName = await send('/alarms', 'POST', {
      alarmName,
      metricName: 'NetworkIn',
      monitoredResourceName: instanceName,
      comparisonOperator: 'GreaterThanThreshold',
      threshold: 1,
      evaluationPeriods: 1,
    });
    const noToken = await send('/alarms', 'POST', {
      alarmName: uniqueName(`${NAME_PREFIX}-token`),
      metricName: 'MetadataNoToken',
      monitoredResourceName: instanceName,
      comparisonOperator: 'GreaterThanThreshold',
      threshold: 0,
      evaluationPeriods: 1,
    });
    const deleted = await send(`/alarms/${alarmName}`, 'DELETE');
    const deletedAgain = await send(`/alarms/${alarmName}`, 'DELETE');

    // Assert
    expect(putResponse.status).toBe(201);
    expect(sameName.status).toBe(409);
    expect(alarm).toMatchObject({
      monitoredResourceName: instanceName,
      monitoredResourceType: 'Instance',
      state: 'INSUFFICIENT_DATA',
      statistic: 'Average',
      unit: 'Percent',
      period: 300,
    });
    expect(tested.status).toBe(204);
    expect([inAlarm, backToOk]).toEqual(['ALARM', 'OK']);
    // The emulator's alarms watch no MetadataNoToken, though its metric data answers it
    expect(noToken.status).toBe(400);
    expect([deleted.status, deletedAgain.status]).toEqual([204, 404]);
  });

  it('should keep an email contact pending verification and an SMS contact valid', async () => {
    // Act
    const email = await send('/contact-methods', 'POST', {
      protocol: 'Email',
      contactEndpoint: 'lc-ls@example.com',
    });
    created.contactProtocols.push('Email');
    const sms = await send('/contact-methods', 'POST', {
      protocol: 'SMS',
      contactEndpoint: '+15555550100',
    });
    created.contactProtocols.push('SMS');
    const verify = await send('/contact-methods/verify', 'POST');
    const { contactMethods } = await readJson<{ contactMethods: ContactMethodSummary[] }>(
      '/contact-methods',
    );
    const deletedEmail = await send('/contact-methods/Email', 'DELETE');
    const deletedSms = await send('/contact-methods/SMS', 'DELETE');
    const deletedAgain = await send('/contact-methods/SMS', 'DELETE');

    // Assert
    expect([email.status, sms.status, verify.status]).toEqual([201, 201, 204]);
    expect(contactMethods).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          protocol: 'Email',
          contactEndpoint: 'lc-ls@example.com',
          status: 'PendingVerification',
        }),
        expect.objectContaining({
          protocol: 'SMS',
          contactEndpoint: '+15555550100',
          status: 'Valid',
        }),
      ]),
    );
    expect([deletedEmail.status, deletedSms.status, deletedAgain.status]).toEqual([204, 204, 404]);
  });
});
