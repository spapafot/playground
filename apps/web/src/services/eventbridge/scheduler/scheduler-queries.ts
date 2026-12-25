import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { RuleState, TagsChange } from '../eventbridge-types';
import { useRefreshingMutation } from '../use-refreshing-mutation';
import { schedulerApi } from './scheduler-api';
import type {
  ScheduleDetail,
  ScheduleEdit,
  ScheduleGroup,
  ScheduleGroupDetail,
  ScheduleRef,
  ScheduleSummary,
} from './scheduler-types';

export const schedulerKeys = {
  schedules: ['eventbridge', 'schedules'] as const,
  scheduleList: (groupName?: string) =>
    ['eventbridge', 'schedules', 'list', groupName ?? null] as const,
  schedule: ({ groupName, name }: ScheduleRef) =>
    ['eventbridge', 'schedules', 'detail', groupName, name] as const,
  groups: ['eventbridge', 'schedule-groups'] as const,
  group: (name: string) => ['eventbridge', 'schedule-groups', name] as const,
};

export function useSchedules(groupName?: string): UseQueryResult<ScheduleSummary[], ApiError> {
  return useQuery<ScheduleSummary[], ApiError>({
    queryKey: schedulerKeys.scheduleList(groupName),
    queryFn: () => schedulerApi.listSchedules(groupName),
  });
}

export function useSchedule(schedule: ScheduleRef): UseQueryResult<ScheduleDetail, ApiError> {
  return useQuery<ScheduleDetail, ApiError>({
    queryKey: schedulerKeys.schedule(schedule),
    queryFn: () => schedulerApi.getSchedule(schedule),
  });
}

export function useScheduleGroups(): UseQueryResult<ScheduleGroup[], ApiError> {
  return useQuery<ScheduleGroup[], ApiError>({
    queryKey: schedulerKeys.groups,
    queryFn: schedulerApi.listGroups,
  });
}

export function useScheduleGroup(name: string): UseQueryResult<ScheduleGroupDetail, ApiError> {
  return useQuery<ScheduleGroupDetail, ApiError>({
    queryKey: schedulerKeys.group(name),
    queryFn: () => schedulerApi.getGroup(name),
  });
}

export function useCreateSchedule() {
  return useRefreshingMutation(schedulerApi.createSchedule, schedulerKeys.schedules);
}

export function useUpdateSchedule(schedule: ScheduleRef) {
  return useRefreshingMutation(
    (edit: ScheduleEdit) => schedulerApi.updateSchedule(schedule, edit),
    schedulerKeys.schedules,
  );
}

export function useSetScheduleState() {
  return useRefreshingMutation(
    ({ schedule, state }: { schedule: ScheduleRef; state: RuleState }) =>
      schedulerApi.setScheduleState(schedule, state),
    schedulerKeys.schedules,
  );
}

export function useDeleteSchedule() {
  // Only the lists: the details page of the deleted schedule may still be open
  return useRefreshingMutation(schedulerApi.deleteSchedule, [...schedulerKeys.schedules, 'list']);
}

export function useCreateScheduleGroup() {
  return useRefreshingMutation(schedulerApi.createGroup, schedulerKeys.groups);
}

export function useDeleteScheduleGroup() {
  return useRefreshingMutation(schedulerApi.deleteGroup, schedulerKeys.groups, { exact: true });
}

export function useSetScheduleGroupTags(name: string) {
  return useRefreshingMutation(
    (change: TagsChange) => schedulerApi.setGroupTags(name, change),
    schedulerKeys.groups,
  );
}
