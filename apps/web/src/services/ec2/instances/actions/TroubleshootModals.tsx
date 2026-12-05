import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import type { ReactNode } from 'react';

import { JsonBlock } from '../../../../components/JsonBlock';
import { formatDetailDate } from '../../ec2-format';
import { useConsoleOutput, useScreenshot } from '../instances-queries';
import type { InstanceSummary } from '../instances-types';

interface TroubleshootModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

function downloadText(text: string, fileName: string): void {
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function ViewerModal({
  header,
  footerActions,
  onDismiss,
  children,
}: {
  header: string;
  footerActions: ReactNode;
  onDismiss: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      visible
      size="max"
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            {footerActions}
            <Button variant="primary" onClick={onDismiss}>
              Close
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}

/** "Get system log": the instance's console output, decoded. */
export function SystemLogModal({ instance, onDismiss }: TroubleshootModalProps) {
  const consoleOutput = useConsoleOutput(instance.instanceId);
  const output = consoleOutput.data?.output ?? '';
  return (
    <ViewerModal
      header="Get system log"
      onDismiss={onDismiss}
      footerActions={
        <Button
          iconName="download"
          disabled={!output}
          onClick={() => downloadText(output, `${instance.instanceId}-system-log.log`)}
        >
          Download
        </Button>
      }
    >
      <SpaceBetween size="m">
        <Box>
          Instance ID: {instance.instanceId}
          {consoleOutput.data?.timestamp &&
            ` - Updated ${formatDetailDate(consoleOutput.data.timestamp)}`}
        </Box>
        {consoleOutput.isPending && <Spinner size="large" />}
        {consoleOutput.error && (
          <Alert type="error" header="Failed to get the system log">
            {consoleOutput.error.message}
          </Alert>
        )}
        {consoleOutput.data &&
          (output ? (
            <JsonBlock text={output} label="System log" showCopyButton />
          ) : (
            <Box color="text-status-inactive">The instance has not written any output yet.</Box>
          ))}
      </SpaceBetween>
    </ViewerModal>
  );
}

/** "Get instance screenshot": the JPEG the emulator renders of the instance's console. */
export function ScreenshotModal({ instance, onDismiss }: TroubleshootModalProps) {
  const screenshot = useScreenshot(instance.instanceId);
  return (
    <ViewerModal
      header="Get instance screenshot"
      onDismiss={onDismiss}
      footerActions={
        <Button
          iconName="refresh"
          loading={screenshot.isFetching}
          onClick={() => void screenshot.refetch()}
        >
          Refresh
        </Button>
      }
    >
      <SpaceBetween size="m">
        <Box>Instance ID: {instance.instanceId}</Box>
        {screenshot.isPending && <Spinner size="large" />}
        {screenshot.error && (
          <Alert type="error" header="Failed to get the instance screenshot">
            {screenshot.error.message}
          </Alert>
        )}
        {screenshot.data && (
          <img
            src={`data:image/jpeg;base64,${screenshot.data}`}
            alt={`Screenshot of ${instance.instanceId}`}
            style={{ maxWidth: '100%' }}
          />
        )}
      </SpaceBetween>
    </ViewerModal>
  );
}
