import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import type { ReactNode } from 'react';

import { useInstance } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';

interface InstanceSettingModalProps {
  header: string;
  instanceId: string;
  /** The primary button; "Save" unless the action names it otherwise. */
  submitLabel?: string;
  submitDisabled?: boolean;
  loading?: boolean;
  size?: 'medium' | 'large';
  onSubmit: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/** The Actions modals' frame: the instance ID first, the setting, then Cancel and the action. */
export function InstanceSettingModal({
  header,
  instanceId,
  submitLabel = 'Save',
  submitDisabled = false,
  loading = false,
  size = 'medium',
  onSubmit,
  onDismiss,
  children,
}: InstanceSettingModalProps) {
  return (
    <Modal
      visible
      size={size}
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={submitDisabled}
              loading={loading}
              onClick={onSubmit}
            >
              {submitLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Instance ID">
          <Box>{instanceId}</Box>
        </FormField>
        {children}
      </SpaceBetween>
    </Modal>
  );
}

interface InstanceDetailGateProps {
  header: string;
  instanceId: string;
  onDismiss: () => void;
  /** Rendered once the instance's details are loaded, so forms can start from them. */
  children: (instance: InstanceDetail) => ReactNode;
}

/** Loads the details a modal starts from (termination protection, metadata options, ...). */
export function InstanceDetailGate({
  header,
  instanceId,
  onDismiss,
  children,
}: InstanceDetailGateProps) {
  const detail = useInstance(instanceId);
  if (detail.data) return <>{children(detail.data)}</>;
  return (
    <Modal visible header={header} closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {detail.error ? (
        <Alert type="error" header="Failed to load the instance">
          {detail.error.message}
        </Alert>
      ) : (
        <Box textAlign="center">
          <Spinner size="large" />
        </Box>
      )}
    </Modal>
  );
}
