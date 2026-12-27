import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useStopBatchInferenceJobs } from '../inference-queries';

interface StopJobsModalProps {
  jobs: readonly { id: string; name: string }[];
  onDismiss: () => void;
  onStopped?: () => void;
}

function describe(jobs: readonly { name: string }[]): string {
  return jobs.length === 1 ? (jobs[0]?.name ?? '') : `${jobs.length} jobs`;
}

/** Built without a capture: a plain confirmation, as stopping cannot be undone. */
export function StopJobsModal({ jobs, onDismiss, onStopped }: StopJobsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stopJobs = useStopBatchInferenceJobs();

  async function stop(): Promise<void> {
    try {
      const result = await stopJobs.mutateAsync(jobs.map((job) => job.id));
      for (const failure of result.failures) {
        const name = jobs.find((job) => job.id === failure.id)?.name ?? failure.id;
        reportError(failure.error, `Failed to stop job ${name}`);
      }
      const stopped = jobs.filter((job) => result.succeeded.includes(job.id));
      if (stopped.length > 0) {
        notify({
          type: 'success',
          content:
            stopped.length === 1
              ? `Stopping batch inference job ${describe(stopped)}.`
              : `Stopping ${stopped.length} batch inference jobs.`,
        });
        onStopped?.();
      }
    } catch (error) {
      reportError(error as ApiError, 'Failed to stop jobs');
    }
    onDismiss();
  }

  return (
    <Modal
      visible
      header={`Stop job ${describe(jobs)}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={stopJobs.isPending} onClick={() => void stop()}>
                Stop job
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      The job stops processing records. Records that were already processed stay in the output S3
      location. You can&apos;t restart a stopped job.
    </Modal>
  );
}
