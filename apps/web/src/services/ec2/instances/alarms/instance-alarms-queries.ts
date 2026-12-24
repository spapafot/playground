import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ApiError } from '../../../../api/client';
import { queryKeys } from '../../../../api/queries';
import { alarmsApi } from '../../../cloudwatch/alarms/alarms-api';
import { alarmsQueryKeys } from '../../../cloudwatch/alarms/alarms-queries';
import type { AlarmSummary, MetricAlarmSettings } from '../../../cloudwatch/alarms/alarms-types';
import { snsApi } from '../../../sns/sns-api';
import { snsQueryKeys } from '../../../sns/sns-queries';

const HTTP_CONFLICT = 409;

export interface SaveInstanceAlarmInput {
  name: string;
  settings: MetricAlarmSettings;
  /** The alarm that the form started from; null for a new one. */
  edited: AlarmSummary | null;
  /** A topic to create for the alarm, whose ARN the settings already hold. */
  newTopicName: string | null;
}

/** CloudWatch replaces an alarm as a whole, so a save would undo what was changed elsewhere. */
async function assertUnchanged(edited: AlarmSummary): Promise<void> {
  const current = await alarmsApi.getAlarm(edited.name);
  if (current.configurationUpdatedTimestamp === edited.configurationUpdatedTimestamp) return;
  throw new ApiError(
    HTTP_CONFLICT,
    'ChangedSinceOpened',
    `The alarm ${edited.name} changed since you opened this page. Nothing was saved. Open the page again to see the current state.`,
  );
}

/** Creates the topic, then the alarm; a topic whose alarm is refused is deleted again. */
async function saveInstanceAlarm({
  name,
  settings,
  edited,
  newTopicName,
}: SaveInstanceAlarmInput): Promise<AlarmSummary> {
  if (edited) await assertUnchanged(edited);
  const topic = newTopicName ? await snsApi.createTopic({ name: newTopicName }) : null;
  try {
    return edited
      ? await alarmsApi.updateAlarm(name, settings)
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
