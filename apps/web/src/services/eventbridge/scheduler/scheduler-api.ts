import { request } from '../../../api/client';
import type { RuleState, TagsChange } from '../eventbridge-types';
import type {
  CreateScheduleGroupInput,
  CreateScheduleInput,
  ScheduleDetail,
  ScheduleEdit,
  ScheduleGroup,
  ScheduleGroupDetail,
  ScheduleRef,
  ScheduleSummary,
} from './scheduler-types';

const SCHEDULES_PATH = '/eventbridge/schedules';
const GROUPS_PATH = '/eventbridge/schedule-groups';

function schedulePath({ groupName, name }: ScheduleRef): string {
  return `${SCHEDULES_PATH}/${encodeURIComponent(groupName)}/${encodeURIComponent(name)}`;
}

function groupPath(name: string): string {
  return `${GROUPS_PATH}/${encodeURIComponent(name)}`;
}

export const schedulerApi = {
  listSchedules: async (groupName?: string): Promise<ScheduleSummary[]> => {
    const query = groupName ? `?group=${encodeURIComponent(groupName)}` : '';
    return (await request<{ schedules: ScheduleSummary[] }>(`${SCHEDULES_PATH}${query}`)).schedules;
  },

  getSchedule: async (schedule: ScheduleRef): Promise<ScheduleDetail> =>
    (await request<{ schedule: ScheduleDetail }>(schedulePath(schedule))).schedule,

  createSchedule: (input: CreateScheduleInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(SCHEDULES_PATH, { method: 'POST', body: input }),

  updateSchedule: (
    schedule: ScheduleRef,
    { input, loaded }: ScheduleEdit,
  ): Promise<{ arn: string }> =>
    request<{ arn: string }>(schedulePath(schedule), {
      method: 'PUT',
      body: { ...input, loaded },
    }),

  setScheduleState: (schedule: ScheduleRef, state: RuleState): Promise<void> =>
    request<void>(`${schedulePath(schedule)}/${state === 'ENABLED' ? 'enable' : 'disable'}`, {
      method: 'POST',
    }),

  deleteSchedule: (schedule: ScheduleRef): Promise<void> =>
    request<void>(schedulePath(schedule), { method: 'DELETE' }),

  listGroups: async (): Promise<ScheduleGroup[]> =>
    (await request<{ scheduleGroups: ScheduleGroup[] }>(GROUPS_PATH)).scheduleGroups,

  getGroup: async (name: string): Promise<ScheduleGroupDetail> =>
    (await request<{ scheduleGroup: ScheduleGroupDetail }>(groupPath(name))).scheduleGroup,

  createGroup: (input: CreateScheduleGroupInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(GROUPS_PATH, { method: 'POST', body: input }),

  deleteGroup: (name: string): Promise<void> =>
    request<void>(groupPath(name), { method: 'DELETE' }),

  setGroupTags: (name: string, change: TagsChange): Promise<void> =>
    request<void>(`${groupPath(name)}/tags`, { method: 'PUT', body: change }),
};
