import { useNotifications, useReportError } from '../../../shell/notifications';
import { pipeToggle } from './pipe-state';
import type { PipeSummary } from './pipe-types';
import { useSetPipeRunning } from './pipes-queries';

/** The Start and Stop button of the list and the details page. */
export function usePipeToggle() {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setRunning = useSetPipeRunning();

  function toggle({ name, state }: Pick<PipeSummary, 'name' | 'state'>): void {
    const isRunning = pipeToggle(state).label === 'Start';
    setRunning.mutate(
      { name, isRunning },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Pipe ${name} is ${isRunning ? 'starting' : 'stopping'}.`,
          }),
        onError: (error) => reportError(error, `Failed to ${isRunning ? 'start' : 'stop'} pipe`),
      },
    );
  }

  return { toggle, isPending: setRunning.isPending };
}
