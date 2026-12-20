import { useNotifications, useReportError } from '../../../shell/notifications';
import { useSetMetricStreamRunning } from './metric-streams-queries';

/** Start and stop, with their messages, for the list and the detail page. */
export function useMetricStreamActions() {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setRunning = useSetMetricStreamRunning();

  function changeState(name: string, running: boolean): void {
    setRunning.mutate(
      { name, running },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Metric stream ${name} was ${running ? 'started' : 'stopped'}.`,
          }),
        onError: (error) =>
          reportError(error, `Failed to ${running ? 'start' : 'stop'} metric stream ${name}`),
      },
    );
  }

  return { changeState, isChangingState: setRunning.isPending };
}
