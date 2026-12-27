import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useStopEvaluationJob } from '../build-assess-queries';

interface JobToStop {
  arn: string;
  name: string;
}

interface StopEvaluationJobsModalProps {
  jobs: readonly JobToStop[];
  onDismiss: () => void;
  onStopped?: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function StopEvaluationJobsModal({
  jobs,
  onDismiss,
  onStopped,
}: StopEvaluationJobsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stopJob = useStopEvaluationJob();
  const [isStopping, setIsStopping] = useState(false);
  const subject = jobs.length === 1 ? (jobs[0]?.name ?? '') : `${jobs.length} evaluation jobs`;

  async function confirm(): Promise<void> {
    setIsStopping(true);
    const outcomes = await Promise.allSettled(jobs.map((job) => stopJob.mutateAsync(job.arn)));
    setIsStopping(false);
    const stopped = jobs.filter((_job, index) => outcomes[index]?.status === 'fulfilled');
    outcomes.forEach((outcome, index) => {
      if (outcome.status === 'rejected') {
        reportError(
          outcome.reason as ApiError,
          `Failed to stop evaluation job ${jobs[index]?.name ?? ''}`,
        );
      }
    });
    if (stopped.length > 0) {
      notify({
        type: 'success',
        content:
          stopped.length === 1
            ? `Stopping evaluation job ${stopped[0]?.name ?? ''}.`
            : `Stopping ${stopped.length} evaluation jobs.`,
      });
      onStopped?.();
    }
    onDismiss();
  }

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header={`Stop ${jobs.length === 1 ? 'evaluation job ' : ''}${subject}?`}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={isStopping} onClick={() => void confirm()}>
                Stop
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      Stop <b>{subject}</b>? A stopped evaluation job cannot be started again.
    </Modal>
  );
}
