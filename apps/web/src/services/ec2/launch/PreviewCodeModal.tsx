import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ApiError } from '../../../api/client';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { useHealth } from '../../../api/queries';
import { buildCliPreview } from './cli-preview';
import type { LaunchPreview } from './launch-types';

const DEFAULT_ENDPOINT = 'https://127.0.0.1:9297';
const DEFAULT_REGION = 'us-east-1';

interface PreviewCodeModalProps {
  preview: LaunchPreview | undefined;
  error: ApiError | null;
  onDismiss: () => void;
}

/** "Preview code": the AWS CLI commands the launch amounts to, against the emulator. */
export function PreviewCodeModal({ preview, error, onDismiss }: PreviewCodeModalProps) {
  const health = useHealth();
  const text = preview
    ? buildCliPreview(preview, {
        endpoint: health.data?.endpoint ?? DEFAULT_ENDPOINT,
        region: health.data?.region ?? DEFAULT_REGION,
      })
    : '';

  return (
    <Modal
      visible
      size="large"
      header="Preview code"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            {preview && (
              <CopyToClipboard
                variant="button"
                textToCopy={text}
                copyButtonText="Copy"
                copySuccessText="Commands copied"
                copyErrorText="The commands could not be copied"
              />
            )}
            <Button variant="primary" onClick={onDismiss}>
              Close
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box>
          The AWS CLI commands that launch the same instances against the emulator. Playground sends
          these requests through its API.
        </Box>
        {error ? (
          <Box color="text-status-error">{error.message}</Box>
        ) : preview ? (
          <JsonBlock text={text} label="AWS CLI commands" />
        ) : (
          <LoadingState text="Building the request" />
        )}
      </SpaceBetween>
    </Modal>
  );
}
