import { useNotifications, useReportError } from '../../../shell/notifications';
import type { RuleState } from '../eventbridge-types';
import { useSetScheduleState } from './scheduler-queries';
import type { ScheduleRef } from './scheduler-types';

/** The Enable and Disable button of the list and the details page. */
export function useScheduleStateToggle() {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setState = useSetScheduleState();

  function toggle({ groupName, name, state }: ScheduleRef & { state: RuleState }): void {
    const isEnabling = state === 'DISABLED';
    setState.mutate(
      { schedule: { groupName, name }, state: isEnabling ? 'ENABLED' : 'DISABLED' },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Schedule ${name} was ${isEnabling ? 'enabled' : 'disabled'}.`,
          }),
        onError: (error) =>
          reportError(error, `Failed to ${isEnabling ? 'enable' : 'disable'} schedule`),
      },
    );
  }

  return { toggle, isPending: setState.isPending };
}
