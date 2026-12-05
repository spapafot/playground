// Fixtures for the Metrics tab and Alarm notifications tests, shaped like the emulator's answers
// (probe of 2026-11-21).
import { INSTANCE_NAME } from '../instances/instances-test-data';
import type { AlarmSummary, ContactMethodSummary } from './monitoring-types';

export const ALARMS_API = '/api/lightsail/alarms';
export const CONTACT_METHODS_API = '/api/lightsail/contact-methods';

export function metricsApi(metric: string, range = '1d', instanceName = INSTANCE_NAME): string {
  return `/api/lightsail/instances/${instanceName}/metrics?metric=${metric}&range=${range}`;
}

export function metricsAnswer(metric: string, label: string) {
  return {
    body: {
      metrics: [
        { id: metric, label, points: [{ timestamp: '2026-11-21T16:30:00.000Z', value: 0 }] },
      ],
      startTime: '2026-11-20T16:32:00.000Z',
      endTime: '2026-11-21T16:32:00.000Z',
    },
  };
}

export function testAlarm(overrides: Partial<AlarmSummary> = {}): AlarmSummary {
  return {
    name: `${INSTANCE_NAME}-CPUUtilization-1`,
    arn: 'arn:aws:lightsail:us-east-1:000000000000:Alarm/507ddf99-e493-8af0-c3cd-787ac6de0ac8',
    createdAt: '2026-11-21T16:32:37.118Z',
    metricName: 'CPUUtilization',
    monitoredResourceName: INSTANCE_NAME,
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
    contactProtocols: ['Email'],
    notificationTriggers: ['ALARM'],
    notificationEnabled: true,
    ...overrides,
  };
}

export function testContact(overrides: Partial<ContactMethodSummary> = {}): ContactMethodSummary {
  return {
    name: 'Email-9a2c648b-3c5c-29c2-09fa-f0b977833355',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:ContactMethod/9a2c648b-3c5c-29c2-09fa-f0b977833355',
    protocol: 'Email',
    contactEndpoint: 'lc-ls@example.com',
    status: 'PendingVerification',
    createdAt: '2026-11-21T16:32:37.093Z',
    ...overrides,
  };
}
