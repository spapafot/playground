import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import type { ReactNode } from 'react';

import { freshData } from '../../../../api/fresh-data';
import { FormModal } from '../../../../components/FormModal';
import type { FailureMessage } from '../../../../shell/notifications';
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
  /** Why the last request failed. Required, so that no action fails without a word. */
  error: FailureMessage | undefined;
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
  error,
  onSubmit,
  onDismiss,
  children,
}: InstanceSettingModalProps) {
  return (
    <FormModal
      header={header}
      size={size}
      saveLabel={submitLabel}
      saveDisabled={submitDisabled}
      saving={loading}
      error={error}
      onSave={onSubmit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Instance ID">
          <Box>{instanceId}</Box>
        </FormField>
        {children}
      </SpaceBetween>
    </FormModal>
  );
}

interface InstanceDetailGateProps {
  header: string;
  instanceId: string;
  onDismiss: () => void;
  /** Rendered once the instance's details are read again, so forms start from the current ones. */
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
  const instance = freshData(detail);
  if (instance) return <>{children(instance)}</>;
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
