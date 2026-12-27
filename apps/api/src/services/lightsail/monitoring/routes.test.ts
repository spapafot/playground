import {
  type Alarm,
  CreateContactMethodCommand,
  DeleteAlarmCommand,
  DeleteContactMethodCommand,
  GetAlarmsCommand,
  GetContactMethodsCommand,
  GetInstanceMetricDataCommand,
  LightsailClient,
  PutAlarmCommand,
  SendContactMethodVerificationCommand,
  TestAlarmCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { toAlarmSummary } from './alarms-service.js';
import { toContactMethodSummary } from './contact-methods-service.js';
import { toInstanceMetricPoints } from './instance-metrics-service.js';
import { createMonitoringRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);
const INSTANCE = 'lc-ls-mon-web';
const ALARM_NAME = 'lc-ls-mon-web-cpu';

const ALARM: Alarm = {
  name: ALARM_NAME,
  arn: 'arn:aws:lightsail:us-east-1:000000000000:Alarm/507ddf99',
  createdAt: new Date('2026-11-21T16:32:37.118Z'),
  monitoredResourceInfo: { name: INSTANCE, resourceType: 'Instance' },
  comparisonOperator: 'GreaterThanOrEqualToThreshold',
  evaluationPeriods: 2,
  period: 300,
  threshold: 80,
  datapointsToAlarm: 1,
  treatMissingData: 'notBreaching',
  statistic: 'Average',
  metricName: 'CPUUtilization',
  state: 'INSUFFICIENT_DATA',
  unit: 'Percent',
  contactProtocols: ['Email', 'SMS'],
  notificationTriggers: ['ALARM', 'OK'],
  notificationEnabled: true,
};

const VALID_ALARM_BODY = {
  alarmName: ALARM_NAME,
  metricName: 'CPUUtilization',
  monitoredResourceName: INSTANCE,
  comparisonOperator: 'GreaterThanOrEqualToThreshold',
  threshold: 80,
  evaluationPeriods: 2,
  datapointsToAlarm: 1,
};

function routes() {
  return withApiErrors(createMonitoringRoutes(createTestLightsailContext()));
}

describe('monitoring mappers', () => {
  it('should map an alarm with its resource, conditions and notifications', () => {
    expect(toAlarmSummary(ALARM)).toEqual({
      name: ALARM_NAME,
      arn: ALARM.arn,
      createdAt: '2026-11-21T16:32:37.118Z',
      metricName: 'CPUUtilization',
      monitoredResourceName: INSTANCE,
      monitoredResourceType: 'Instance',
      comparisonOperator: 'GreaterThanOrEqualToThreshold',
      threshold: 80,
      evaluationPeriods: 2,
      datapointsToAlarm: 1,
      period: 300,
      statistic: 'Average',
      unit: 'Percent',
      treatMissingData: 'notBreaching',
      state: 'INSUFFICIENT_DATA',
      contactProtocols: ['Email', 'SMS'],
      notificationTriggers: ['ALARM', 'OK'],
      notificationEnabled: true,
    });
  });

  it('should map a contact method', () => {
    expect(
      toContactMethodSummary({
        name: 'Email-9a2c648b',
        protocol: 'Email',
        contactEndpoint: 'lc-ls@example.com',
        status: 'PendingVerification',
        createdAt: new Date('2026-11-21T16:32:37.093Z'),
      }),
    ).toEqual({
      name: 'Email-9a2c648b',
      arn: null,
      protocol: 'Email',
      contactEndpoint: 'lc-ls@example.com',
      status: 'PendingVerification',
      createdAt: '2026-11-21T16:32:37.093Z',
    });
  });

  it('should take the statistic asked for, scale it and sort by time', () => {
    const points = toInstanceMetricPoints(
      [
        { timestamp: new Date('2026-11-21T16:35:00.000Z'), average: 120, sum: 999 },
        { timestamp: new Date('2026-11-21T16:30:00.000Z'), average: 60 },
        { average: 1 },
      ],
      'Average',
      1 / 60,
    );

    expect(points).toEqual([
      { timestamp: '2026-11-21T16:30:00.000Z', value: 1 },
      { timestamp: '2026-11-21T16:35:00.000Z', value: 2 },
    ]);
  });
});

describe('Lightsail monitoring routes', () => {
  beforeEach(() => {
    lightsailMock.reset();
    lightsailMock.on(GetAlarmsCommand).resolves({ alarms: [ALARM] });
  });

  describe('GET /instances/:name/metrics', () => {
    it('should read the metric with its own unit and statistic and answer a MetricSeries', async () => {
      // Arrange
      lightsailMock.on(GetInstanceMetricDataCommand).resolves({
        metricData: [{ sum: 0, timestamp: new Date('2026-11-21T16:30:00.000Z'), unit: 'Bytes' }],
      });

      // Act
      const response = await callRoute(
        routes(),
        `/instances/${INSTANCE}/metrics?metric=NetworkIn&range=1h`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        metrics: [
          {
            id: 'NetworkIn',
            label: 'Network in',
            points: [{ timestamp: '2026-11-21T16:30:00.000Z', value: 0 }],
          },
        ],
      });
      expect(
        lightsailMock.commandCalls(GetInstanceMetricDataCommand)[0]?.args[0].input,
      ).toMatchObject({
        instanceName: INSTANCE,
        metricName: 'NetworkIn',
        unit: 'Bytes',
        statistics: ['Sum'],
        period: 60,
      });
    });

    it('should refuse a metric that instances do not publish', async () => {
      const response = await callRoute(
        routes(),
        `/instances/${INSTANCE}/metrics?metric=FreeStorageSpace`,
      );

      expect(response.status).toBe(400);
    });
  });

  describe('alarms', () => {
    it('should list the alarms of one resource', async () => {
      // Act
      const response = await callRoute(routes(), `/alarms?resource=${INSTANCE}`);

      // Assert
      expect(response.body).toMatchObject({ alarms: [{ name: ALARM_NAME }] });
      expect(lightsailMock.commandCalls(GetAlarmsCommand)[0]?.args[0].input).toMatchObject({
        monitoredResourceName: INSTANCE,
      });
    });

    it('should create an alarm with the defaults and answer 201 with it', async () => {
      // Arrange
      lightsailMock
        .on(GetAlarmsCommand)
        .rejectsOnce(lightsailError('NotFoundException'))
        .resolves({ alarms: [ALARM] });
      lightsailMock.on(PutAlarmCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/alarms', 'POST', VALID_ALARM_BODY);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        alarm: { name: ALARM_NAME, state: 'INSUFFICIENT_DATA' },
      });
      expect(lightsailMock.commandCalls(PutAlarmCommand)[0]?.args[0].input).toEqual({
        ...VALID_ALARM_BODY,
        treatMissingData: 'missing',
        contactProtocols: [],
        notificationTriggers: [],
        notificationEnabled: true,
      });
    });

    it('should refuse a name that an alarm has already, as PutAlarm would replace it', async () => {
      const response = await callRoute(routes(), '/alarms', 'POST', VALID_ALARM_BODY);

      expect(response.status).toBe(409);
      expect(lightsailMock.commandCalls(PutAlarmCommand)).toHaveLength(0);
    });

    it('should refuse more datapoints to alarm than evaluation periods', async () => {
      const response = await callRoute(routes(), '/alarms', 'POST', {
        ...VALID_ALARM_BODY,
        datapointsToAlarm: 3,
      });

      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(PutAlarmCommand)).toHaveLength(0);
    });

    it('should test and delete an alarm', async () => {
      // Arrange
      lightsailMock.on(TestAlarmCommand).resolves({});
      lightsailMock.on(DeleteAlarmCommand).resolves({});

      // Act
      const tested = await callRoute(routes(), `/alarms/${ALARM_NAME}/test`, 'POST', {
        state: 'ALARM',
      });
      const deleted = await callRoute(routes(), `/alarms/${ALARM_NAME}`, 'DELETE');

      // Assert
      expect([tested.status, deleted.status]).toEqual([204, 204]);
      expect(lightsailMock.commandCalls(TestAlarmCommand)[0]?.args[0].input).toEqual({
        alarmName: ALARM_NAME,
        state: 'ALARM',
      });
    });
  });

  describe('contact methods', () => {
    it('should create an email contact and answer 201 with it as read back', async () => {
      // Arrange
      lightsailMock.on(CreateContactMethodCommand).resolves({});
      lightsailMock.on(GetContactMethodsCommand).resolves({
        contactMethods: [
          {
            protocol: 'Email',
            contactEndpoint: 'lc-ls@example.com',
            status: 'PendingVerification',
          },
        ],
      });

      // Act
      const response = await callRoute(routes(), '/contact-methods', 'POST', {
        protocol: 'Email',
        contactEndpoint: 'lc-ls@example.com',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        contactMethod: { protocol: 'Email', status: 'PendingVerification' },
      });
      expect(lightsailMock.commandCalls(GetContactMethodsCommand)[0]?.args[0].input).toEqual({
        protocols: ['Email'],
      });
    });

    it('should accept an address with a special character, as Lightsail does', async () => {
      lightsailMock.on(CreateContactMethodCommand).resolves({});
      lightsailMock.on(GetContactMethodsCommand).resolves({
        contactMethods: [{ protocol: 'Email', contactEndpoint: 'a&b@example.com' }],
      });

      const { status } = await callRoute(routes(), '/contact-methods', 'POST', {
        protocol: 'Email',
        contactEndpoint: 'a&b@example.com',
      });

      expect(status).toBe(201);
    });

    it('should refuse an SMS number outside E.164 and an invalid email', async () => {
      const sms = await callRoute(routes(), '/contact-methods', 'POST', {
        protocol: 'SMS',
        contactEndpoint: '5555550100',
      });
      const email = await callRoute(routes(), '/contact-methods', 'POST', {
        protocol: 'Email',
        contactEndpoint: 'not-an-email',
      });

      expect([sms.status, email.status]).toEqual([400, 400]);
      expect(lightsailMock.commandCalls(CreateContactMethodCommand)).toHaveLength(0);
    });

    it('should delete by protocol and send the email verification', async () => {
      // Arrange
      lightsailMock.on(DeleteContactMethodCommand).resolves({});
      lightsailMock.on(SendContactMethodVerificationCommand).resolves({});

      // Act
      const deleted = await callRoute(routes(), '/contact-methods/SMS', 'DELETE');
      const refused = await callRoute(routes(), '/contact-methods/Fax', 'DELETE');
      const verified = await callRoute(routes(), '/contact-methods/verify', 'POST');

      // Assert
      expect([deleted.status, refused.status, verified.status]).toEqual([204, 400, 204]);
      expect(
        lightsailMock.commandCalls(SendContactMethodVerificationCommand)[0]?.args[0].input,
      ).toEqual({ protocol: 'Email' });
    });
  });
});
