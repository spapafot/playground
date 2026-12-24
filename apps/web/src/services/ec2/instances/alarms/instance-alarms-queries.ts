import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { queryKeys } from '../../../../api/queries';
import { alarmsApi } from '../../../cloudwatch/alarms/alarms-api';
import { alarmsQueryKeys } from '../../../cloudwatch/alarms/alarms-queries';
import type { AlarmSummary, MetricAlarmSettings } from '../../../cloudwatch/alarms/alarms-types';
import { snsApi } from '../../../sns/sns-api';
import { snsQueryKeys } from '../../../sns/sns-queries';

export interface SaveInstanceAlarmInput {
  name: string;
  settings: MetricAlarmSettings;
  /** The settings that the form was filled from; null for a new alarm. */
  loaded: MetricAlarmSettings | null;
  /** A topic to create for the alarm, whose ARN the settings already hold. */
  newTopicName: string | null;
}

/** Creates the topic, then the alarm; a topic whose alarm is refused is deleted again. */
async function saveInstanceAlarm({
  name,
  settings,
  loaded,
  newTopicName,
}: SaveInstanceAlarmInput): Promise<AlarmSummary> {
  const topic = newTopicName ? await snsApi.createTopic({ name: newTopicName }) : null;
  try {
    return loaded
      ? await alarmsApi.updateAlarm(name, { settings, loaded })
      : await alarmsApi.createAlarm({ name, ...settings });
  } catch (error) {
    if (topic) await snsApi.deleteTopic(topic.arn).catch(() => undefined);
    throw error;
  }
}

export function useSaveInstanceAlarm(): UseMutationResult<
  AlarmSummary,
  ApiError,
  SaveInstanceAlarmInput
> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, SaveInstanceAlarmInput>({
    mutationFn: saveInstanceAlarm,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.alarms }),
        queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.snsTopics }),
        queryClient.invalidateQueries({ queryKey: snsQueryKeys.topics }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}
