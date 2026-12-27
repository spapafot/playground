import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useStopCustomizationJob } from '../customization-queries';

interface StopCustomizationJobModalProps {
  job: { arn: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture: a plain confirmation, as a stopped job cannot be restarted. */
export function StopCustomizationJobModal({ job, onDismiss }: StopCustomizationJobModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stopJob = useStopCustomizationJob();

  function stop(): void {
    stopJob.mutate(job.arn, {
      onSuccess: () =>
        notify({ type: 'success', content: `Stopping customization job ${job.name}.` }),
      onError: (error) => reportError(error, `Failed to stop job ${job.name}`),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={`Stop job ${job.name}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={stopJob.isPending} onClick={stop}>
                Stop job
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      The job stops training. You can&apos;t restart a stopped job.
    </Modal>
  );
}
