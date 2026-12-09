import { request } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import type { MetricTimeWindow } from '../../../components/metric-time-range';
import { appApiPath } from '../amplify-api';
import type {
  AccessLogs,
  AccessLogsInput,
  AlarmTopic,
  AmplifyAlarm,
  CreateAlarmInput,
} from './monitoring-types';

/** The Monitoring area's calls: alarms, their SNS topics, metrics and access logs. */
export const monitoringApi = {
  listAlarms: async (appId: string): Promise<AmplifyAlarm[]> =>
    (await request<{ alarms: AmplifyAlarm[] }>(appApiPath(appId, '/alarms'))).alarms,
  createAlarm: async (appId: string, input: CreateAlarmInput): Promise<AmplifyAlarm> =>
    (
      await request<{ alarm: AmplifyAlarm }>(appApiPath(appId, '/alarms'), {
        method: 'POST',
        body: input,
      })
    ).alarm,
  deleteAlarms: (appId: string, alarmNames: string[]): Promise<void> =>
    request<void>(appApiPath(appId, '/alarms'), { method: 'DELETE', body: { alarmNames } }),
  listAlarmTopics: async (appId: string): Promise<AlarmTopic[]> =>
    (await request<{ topics: AlarmTopic[] }>(appApiPath(appId, '/alarm-topics'))).topics,
  getMetrics: async (appId: string, window: MetricTimeWindow): Promise<MetricSeries[]> => {
    const query = new URLSearchParams({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
    });
    return (
      await request<{ metrics: MetricSeries[] }>(appApiPath(appId, `/metrics?${query.toString()}`))
    ).metrics;
  },
  generateAccessLogs: async (appId: string, input: AccessLogsInput): Promise<AccessLogs> => {
    const result = await request<{ accessLogs: AccessLogs['entries']; csv: string }>(
      appApiPath(appId, '/access-logs'),
      { method: 'POST', body: input },
    );
    return { entries: result.accessLogs, csv: result.csv };
  },
};
