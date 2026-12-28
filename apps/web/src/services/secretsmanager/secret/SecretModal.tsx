import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal, { type ModalProps } from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { type ApiError, isChangedSinceOpened, isUnsupported } from '../../../api/client';

interface SecretModalProps {
  header: string;
  primaryLabel: string;
  loading: boolean;
  /** While the content is still loading, or could not be loaded. */
  primaryDisabled?: boolean;
  /**
   * The failed request's error. It shows inside the modal, so what was entered is kept. After a
   * change made elsewhere the content shows a ChangedElsewhereAlert instead.
   */
  error: ApiError | null;
  onPrimary: () => void;
  onDismiss: () => void;
  size?: ModalProps.Size;
  /** The console has the buttons of the rotation dialog on the left. */
  hasButtonsAtStart?: boolean;
  children: ReactNode;
}

/**
 * The secret page's modals, built without a capture: the content, the emulator's error when the
 * request fails, and "Cancel" with the primary action. Mount it only while it is open.
 */
export function SecretModal({
  header,
  primaryLabel,
  loading,
  primaryDisabled = false,
  error,
  onPrimary,
  onDismiss,
  size = 'medium',
  hasButtonsAtStart = false,
  children,
}: SecretModalProps) {
  return (
    <Modal
      visible
      size={size}
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float={hasButtonsAtStart ? undefined : 'right'}>
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button
                variant="primary"
                loading={loading}
                disabled={primaryDisabled}
                onClick={onPrimary}
              >
                {primaryLabel}
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        {children}
        {error &&
          !isChangedSinceOpened(error) &&
          (isUnsupported(error) ? (
            <Alert type="info" header="Not supported by the emulator">
              {error.message}
            </Alert>
          ) : (
            <Alert type="error">{error.message}</Alert>
          ))}
      </SpaceBetween>
    </Modal>
  );
}
