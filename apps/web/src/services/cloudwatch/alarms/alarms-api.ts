import { request } from '../../../api/client';
import type { TagsChange } from '../components/ManageTagsModal';
import type {
  AlarmContributor,
  AlarmEdit,
  AlarmHistoryEntry,
  AlarmSummary,
  CompositeAlarmSettings,
  CreateAlarmInput,
  CreateCompositeAlarmInput,
  CreateLogAlarmInput,
  CreateQueryAlarmInput,
  LogAlarmSettings,
  QueryAlarmEdit,
  CreateMuteRuleInput,
  MetricAlarmEdit,
  MutedAlarm,
  MuteRuleDetail,
  MuteRuleSettings,
  MuteRuleSummary,
  ScalingPolicyOption,
  SnsTopicOption,
} from './alarms-types';

/** Alarm names may hold slashes and spaces, so each one is a single encoded path segment. */
export function alarmApiPath(name: string): string {
  return `/cloudwatch/alarms/${encodeURIComponent(name)}`;
}

function muteRuleApiPath(name: string): string {
  return `/cloudwatch/alarm-mute-rules/${encodeURIComponent(name)}`;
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

  /** Changes only what differs between the settings and `loaded`. */
  updateAlarm: async (
    name: string,
    { settings, loaded }: MetricAlarmEdit,
  ): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>(alarmApiPath(name), {
      method: 'PUT',
      body: { ...settings, loaded },
    });
    return body.alarm;
  },

  createLogAlarm: async (input: CreateLogAlarmInput): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>('/cloudwatch/log-alarms', {
      method: 'POST',
      body: input,
    });
    return body.alarm;
  },

  updateLogAlarm: async (
    name: string,
    { settings, loaded }: AlarmEdit<LogAlarmSettings>,
  ): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>(
      `/cloudwatch/log-alarms/${encodeURIComponent(name)}`,
      { method: 'PUT', body: { ...settings, loaded } },
    );
    return body.alarm;
  },

  createQueryAlarm: async (input: CreateQueryAlarmInput): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>('/cloudwatch/query-alarms', {
      method: 'POST',
      body: input,
    });
    return body.alarm;
  },

  updateQueryAlarm: async (
    name: string,
    { settings, loaded }: QueryAlarmEdit,
  ): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>(
      `/cloudwatch/query-alarms/${encodeURIComponent(name)}`,
      { method: 'PUT', body: { ...settings, loaded } },
    );
    return body.alarm;
  },

  getContributors: async (name: string): Promise<AlarmContributor[]> => {
    const body = await request<{ contributors: AlarmContributor[] }>(
      `${alarmApiPath(name)}/contributors`,
    );
    return body.contributors;
  },

  getParentAlarms: async (name: string): Promise<AlarmSummary[]> => {
    const body = await request<{ alarms: AlarmSummary[] }>(`${alarmApiPath(name)}/parents`);
    return body.alarms;
  },

  createCompositeAlarm: async (input: CreateCompositeAlarmInput): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>('/cloudwatch/composite-alarms', {
      method: 'POST',
      body: input,
    });
    return body.alarm;
  },

  updateCompositeAlarm: async (
    name: string,
    { settings, loaded }: AlarmEdit<CompositeAlarmSettings>,
  ): Promise<AlarmSummary> => {
    const body = await request<{ alarm: AlarmSummary }>(
      `/cloudwatch/composite-alarms/${encodeURIComponent(name)}`,
      { method: 'PUT', body: { ...settings, loaded } },
    );
    return body.alarm;
  },

  getAlarmTags: async (name: string): Promise<Record<string, string>> => {
    const body = await request<{ tags: Record<string, string> }>(`${alarmApiPath(name)}/tags`);
    return body.tags;
  },

  setAlarmTags: (name: string, change: TagsChange): Promise<void> =>
    request<void>(`${alarmApiPath(name)}/tags`, { method: 'PUT', body: change }),

  /** The alarms a composite alarm's rule names. */
  getChildAlarms: async (name: string): Promise<AlarmSummary[]> => {
    const body = await request<{ alarms: AlarmSummary[] }>(`${alarmApiPath(name)}/children`);
    return body.alarms;
  },

  listScalingPolicies: async (): Promise<ScalingPolicyOption[]> => {
    const body = await request<{ scalingPolicies: ScalingPolicyOption[] }>(
      '/cloudwatch/alarm-scaling-policies',
    );
    return body.scalingPolicies;
  },

  listMuteRules: async (): Promise<MuteRuleSummary[]> => {
    const body = await request<{ muteRules: MuteRuleSummary[] }>('/cloudwatch/alarm-mute-rules');
    return body.muteRules;
  },

  getMuteRule: async (name: string): Promise<MuteRuleDetail> => {
    const body = await request<{ muteRule: MuteRuleDetail }>(muteRuleApiPath(name));
    return body.muteRule;
  },

  createMuteRule: async (input: CreateMuteRuleInput): Promise<MuteRuleDetail> => {
    const body = await request<{ muteRule: MuteRuleDetail }>('/cloudwatch/alarm-mute-rules', {
      method: 'POST',
      body: input,
    });
    return body.muteRule;
  },

  updateMuteRule: async (
    name: string,
    { settings, loaded }: AlarmEdit<MuteRuleSettings>,
  ): Promise<MuteRuleDetail> => {
    const body = await request<{ muteRule: MuteRuleDetail }>(muteRuleApiPath(name), {
      method: 'PUT',
      body: { ...settings, loaded },
    });
    return body.muteRule;
  },

  deleteMuteRule: (name: string): Promise<void> =>
    request<void>(muteRuleApiPath(name), { method: 'DELETE' }),

  listMutedAlarms: async (): Promise<MutedAlarm[]> => {
    const body = await request<{ mutedAlarms: MutedAlarm[] }>('/cloudwatch/muted-alarms');
    return body.mutedAlarms;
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
