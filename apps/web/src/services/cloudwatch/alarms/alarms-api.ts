import { request } from '../../../api/client';
import type {
  AlarmHistoryEntry,
  AlarmSummary,
  CreateAlarmInput,
  SnsTopicOption,
} from './alarms-types';

/** Alarm names may hold slashes and spaces, so each one is a single encoded path segment. */
export function alarmApiPath(name: string): string {
  return `/cloudwatch/alarms/${encodeURIComponent(name)}`;
}

function isSnsTopicOption(value: unknown): value is SnsTopicOption {
  return (
    typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    typeof value.name === 'string' &&
    'arn' in value &&
    typeof value.arn === 'string'
  );
}

export const alarmsApi = {
  listAlarms: async (): Promise<AlarmSummary[]> => {
    const body = await request<{ alarms: AlarmSummary[] }>('/cloudwatch/alarms');
    return body.alarms;
  },

  getAlarm: async (name: string): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>(alarmApiPath(name));
    return body.alarm;
  },

  createAlarm: async (input: CreateAlarmInput): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>('/cloudwatch/alarms', {
      method: 'POST',
      body: input,
    });
    return body.alarm;
  },

  deleteAlarm: (name: string): Promise<void> =>
    request<void>(alarmApiPath(name), { method: 'DELETE' }),

  setActionsEnabled: (name: string, enabled: boolean): Promise<void> =>
    request<void>(`${alarmApiPath(name)}/actions-enabled`, { method: 'PUT', body: { enabled } }),

  getAlarmHistory: async (name: string): Promise<AlarmHistoryEntry[]> => {
    const body = await request<{ items: AlarmHistoryEntry[] }>(`${alarmApiPath(name)}/history`);
    return body.items;
  },

  /**
   * The SNS module is built separately, so its response is checked here instead of trusted;
   * a shape the picker cannot read counts as a failure.
   */
  listSnsTopics: async (): Promise<SnsTopicOption[]> => {
    const body = await request<unknown>('/sns/topics');
    const topics =
      typeof body === 'object' && body !== null && 'topics' in body ? body.topics : undefined;
    if (!Array.isArray(topics) || !topics.every(isSnsTopicOption)) {
      throw new Error('The SNS topic list has an unexpected shape.');
    }
    return topics.map((topic) => ({ name: topic.name, arn: topic.arn }));
  },
};
