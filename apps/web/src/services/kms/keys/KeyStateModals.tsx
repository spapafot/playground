import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

const MIN_DELETION_WINDOW_DAYS = 7;
const MAX_DELETION_WINDOW_DAYS = 30;
const WHOLE_NUMBER = /^\d+$/;

interface KeyStateModalProps {
  keyIds: readonly string[];
  isSubmitting: boolean;
  onDismiss: () => void;
}

function KeyIdList({ keyIds }: { keyIds: readonly string[] }) {
  return (
    <ul>
      {keyIds.map((keyId) => (
        <li key={keyId}>
          <Box variant="code">{keyId}</Box>
        </li>
      ))}
    </ul>
  );
}

function ModalFooter({
  confirmLabel,
  confirmDisabled,
  isSubmitting,
  onConfirm,
  onDismiss,
}: {
  confirmLabel: string;
  confirmDisabled: boolean;
  isSubmitting: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <Box float="right">
      <SpaceBetween direction="horizontal" size="xs">
        <Button variant="link" onClick={onDismiss}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={confirmDisabled}
          loading={isSubmitting}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </SpaceBetween>
    </Box>
  );
}

/** Built without a capture. Mount it only while it is open. */
export function DisableKeysModal({
  keyIds,
  isSubmitting,
  onDismiss,
  onConfirm,
}: KeyStateModalProps & { onConfirm: () => void }) {
  const [confirmed, setConfirmed] = useState(false);
  const single = keyIds.length === 1;
  const confirmLabel = single ? 'Disable key' : 'Disable keys';

  return (
    <Modal
      visible
      header={confirmLabel}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <ModalFooter
          confirmLabel={confirmLabel}
          confirmDisabled={!confirmed}
          isSubmitting={isSubmitting}
          onConfirm={onConfirm}
          onDismiss={onDismiss}
        />
      }
    >
      <SpaceBetween size="m">
        <Box>
          Disabling a KMS key prevents it from being used in cryptographic operations. You can
          enable it again at any time.
        </Box>
        <KeyIdList keyIds={keyIds} />
        <Checkbox checked={confirmed} onChange={({ detail }) => setConfirmed(detail.checked)}>
          {single
            ? 'Confirm that you want to disable this key.'
            : 'Confirm that you want to disable these keys.'}
        </Checkbox>
      </SpaceBetween>
    </Modal>
  );
}

const WINDOW_RULE = 'Enter a whole number of days from 7 to 30.';

function windowError(text: string): string | null {
  const days = Number(text);
  if (
    !WHOLE_NUMBER.test(text) ||
    days < MIN_DELETION_WINDOW_DAYS ||
    days > MAX_DELETION_WINDOW_DAYS
  ) {
    return WINDOW_RULE;
  }
  return null;
}

/** Built without a capture. Mount it only while it is open. */
export function ScheduleKeyDeletionModal({
  keyIds,
  isSubmitting,
  onDismiss,
  onConfirm,
}: KeyStateModalProps & { onConfirm: (pendingWindowInDays: number) => void }) {
  const [windowText, setWindowText] = useState(String(MAX_DELETION_WINDOW_DAYS));
  const [confirmed, setConfirmed] = useState(false);
  const error = windowError(windowText.trim());
  const single = keyIds.length === 1;

  return (
    <Modal
      visible
      header="Schedule key deletion"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <ModalFooter
          confirmLabel="Schedule deletion"
          confirmDisabled={!confirmed || error !== null}
          isSubmitting={isSubmitting}
          onConfirm={() => onConfirm(Number(windowText.trim()))}
          onDismiss={onDismiss}
        />
      }
    >
      <SpaceBetween size="m">
        <Alert type="warning">
          After the waiting period ends, AWS KMS deletes the KMS key and all data encrypted under it
          becomes unrecoverable. While the key is pending deletion, it can&apos;t be used in
          cryptographic operations.
        </Alert>
        <KeyIdList keyIds={keyIds} />
        <FormField
          label="Waiting period (in days)"
          // The error repeats the rule, so the rule shows once: as the error when it is broken
          constraintText={error === null ? WINDOW_RULE : undefined}
          errorText={error ?? undefined}
        >
          <Input
            value={windowText}
            inputMode="numeric"
            onChange={({ detail }) => setWindowText(detail.value)}
          />
        </FormField>
        <Checkbox checked={confirmed} onChange={({ detail }) => setConfirmed(detail.checked)}>
          {`Confirm that you want to schedule ${single ? 'this key' : 'these keys'} for deletion ${
            error === null
              ? `after a ${windowText.trim()} day waiting period`
              : 'after the waiting period'
          }.`}
        </Checkbox>
      </SpaceBetween>
    </Modal>
  );
}
