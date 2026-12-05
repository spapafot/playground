import { request } from '../../../api/client';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { resourceApiPath } from '../lightsail-api';
import type {
  AlarmState,
  AlarmSummary,
  ContactMethodSummary,
  ContactProtocol,
  InstanceMetricName,
  MetricsAnswer,
  PutAlarmInput,
} from './monitoring-types';

/** Instance metrics, alarms and the contacts alarm notifications go to. */
export const monitoringApi = {
  getInstanceMetric: (
    instanceName: string,
    metric: InstanceMetricName,
    range: MetricTimeRangeId,
  ): Promise<MetricsAnswer> =>
    request<MetricsAnswer>(
      `${resourceApiPath('instances', instanceName)}/metrics?metric=${metric}&range=${range}`,
    ),

  listAlarms: async (): Promise<AlarmSummary[]> =>
    (await request<{ alarms: AlarmSummary[] }>('/lightsail/alarms')).alarms,

  putAlarm: async (input: PutAlarmInput): Promise<AlarmSummary> =>
    (await request<{ alarm: AlarmSummary }>('/lightsail/alarms', { method: 'POST', body: input }))
      .alarm,

  deleteAlarm: async (name: string): Promise<void> => {
    await request<void>(resourceApiPath('alarms', name), { method: 'DELETE' });
  },

  testAlarm: async ({ name, state }: { name: string; state: AlarmState }): Promise<void> => {
    await request<void>(`${resourceApiPath('alarms', name)}/test`, {
      method: 'POST',
      body: { state },
    });
  },

  listContactMethods: async (): Promise<ContactMethodSummary[]> =>
    (await request<{ contactMethods: ContactMethodSummary[] }>('/lightsail/contact-methods'))
      .contactMethods,

  createContactMethod: async ({
    protocol,
    contactEndpoint,
  }: {
    protocol: ContactProtocol;
    contactEndpoint: string;
  }): Promise<ContactMethodSummary> =>
    (
      await request<{ contactMethod: ContactMethodSummary }>('/lightsail/contact-methods', {
        method: 'POST',
        body: { protocol, contactEndpoint },
      })
    ).contactMethod,

  deleteContactMethod: async (protocol: ContactProtocol): Promise<void> => {
    await request<void>(resourceApiPath('contact-methods', protocol), { method: 'DELETE' });
  },

  sendEmailVerification: async (): Promise<void> => {
    await request<void>('/lightsail/contact-methods/verify', { method: 'POST' });
  },
};
