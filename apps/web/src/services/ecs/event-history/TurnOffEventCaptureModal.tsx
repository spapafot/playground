import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useSetEventCapture } from './event-history-queries';

interface TurnOffEventCaptureModalProps {
  cluster: string;
  logGroupName: string;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function TurnOffEventCaptureModal({
  cluster,
  logGroupName,
  onDismiss,
}: TurnOffEventCaptureModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setEventCapture = useSetEventCapture(cluster);

  function turnOff(): void {
    setEventCapture.mutate(false, {
      onSuccess: () =>
        notify({ type: 'success', content: `Event capture was turned off for ${cluster}.` }),
      onError: (error) => reportError(error, 'Failed to turn off event capture'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Turn off event capture"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setEventCapture.isPending} onClick={turnOff}>
              Turn off
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      The EventBridge rule is deleted and new events are no longer saved. The events so far stay in
      the log group <Box variant="code">{logGroupName}</Box>, and show here again when you turn on
      event capture.
    </Modal>
  );
}
