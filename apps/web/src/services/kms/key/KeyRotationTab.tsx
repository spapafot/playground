import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import type { ApiError } from '../../../api/client';
import { useNotifications } from '../../../shell/notifications';
import {
  formatDays,
  formatKeyMaterialState,
  formatKmsDateTime,
  formatRotationType,
  formatText,
} from '../kms-format';
import { useKeyRotation, usePutKeyRotation, useRotateKeyNow } from '../kms-queries';
import type { KeyRotation, KeyRotationEntry } from '../kms-types';

const MIN_ROTATION_DAYS = 90;
const MAX_ROTATION_DAYS = 2560;
const DEFAULT_ROTATION_DAYS = 365;
const WHOLE_NUMBER = /^\d+$/;

const ROTATION_COLUMNS: TableProps.ColumnDefinition<KeyRotationEntry>[] = [
  {
    id: 'rotationDate',
    header: 'Rotation date',
    cell: (entry) => formatKmsDateTime(entry.rotationDate),
    isRowHeader: true,
  },
  {
    id: 'rotationType',
    header: 'Rotation type',
    cell: (entry) => formatRotationType(entry.rotationType),
  },
  {
    id: 'keyMaterialId',
    header: 'Key material ID',
    cell: (entry) => formatText(entry.keyMaterialId),
  },
  {
    id: 'keyMaterialState',
    header: 'Key material state',
    cell: (entry) => formatKeyMaterialState(entry.keyMaterialState),
  },
];

/** A refusal shown inside the dialog that caused it, not behind it. */
function MutationError({ error, header }: { error: ApiError | null; header: string }) {
  if (!error) return null;
  return (
    <Alert type="error" header={header}>
      {error.message}
    </Alert>
  );
}

function periodError(text: string): string | null {
  const days = Number(text);
  if (!WHOLE_NUMBER.test(text) || days < MIN_ROTATION_DAYS || days > MAX_ROTATION_DAYS) {
    return 'Enter a whole number of days from 90 to 2560.';
  }
  return null;
}

interface EditRotationModalProps {
  keyId: string;
  rotation: KeyRotation;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function EditRotationModal({ keyId, rotation, onDismiss }: EditRotationModalProps) {
  const { notify } = useNotifications();
  const putRotation = usePutKeyRotation(keyId);
  const [enabled, setEnabled] = useState(rotation.enabled);
  const [periodText, setPeriodText] = useState(
    String(rotation.periodInDays ?? DEFAULT_ROTATION_DAYS),
  );
  const error = enabled ? periodError(periodText.trim()) : null;

  function save(): void {
    if (error !== null) return;
    const periodInDays = enabled ? Number(periodText.trim()) : DEFAULT_ROTATION_DAYS;
    putRotation.mutate(
      { enabled, periodInDays },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Updated the automatic key rotation of ${keyId}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <Modal
      visible
      header="Edit automatic key rotation"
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
              disabled={error !== null}
              loading={putRotation.isPending}
              onClick={save}
            >
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <MutationError error={putRotation.error} header="Failed to update key rotation" />
        <Checkbox checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
          Automatically rotate this KMS key
        </Checkbox>
        <FormField
          label="Rotation period (in days)"
          constraintText="Enter a whole number of days from 90 to 2560."
          errorText={error ?? undefined}
        >
          <Input
            value={periodText}
            inputMode="numeric"
            disabled={!enabled}
            onChange={({ detail }) => setPeriodText(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}

function RotateNowModal({ keyId, onDismiss }: { keyId: string; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const rotateNow = useRotateKeyNow(keyId);

  function confirm(): void {
    rotateNow.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Started rotating the key material of ${keyId}.` });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header="Rotate key material now"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={rotateNow.isPending} onClick={confirm}>
              Rotate now
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <MutationError error={rotateNow.error} header="Failed to rotate key material" />
        <Box>
          KMS creates new key material for <b>{keyId}</b>. Data encrypted under the earlier key
          material can still be decrypted.
        </Box>
      </SpaceBetween>
    </Modal>
  );
}

type OpenModal = 'edit' | 'rotateNow' | null;

interface KeyRotationTabProps {
  keyId: string;
  /** False on keys pending deletion. */
  editable: boolean;
  /** KMS changes the rotation of an enabled key only (DisabledException otherwise). */
  keyEnabled: boolean;
}

/** Built without a capture. */
export function KeyRotationTab({ keyId, editable, keyEnabled }: KeyRotationTabProps) {
  const { data: rotation, error, isPending, refetch } = useKeyRotation(keyId);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const canChange = editable && keyEnabled;

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="key rotation"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading key rotation" />;

  const inProgress = rotation.onDemandRotationStartDate !== null;

  return (
    <SpaceBetween size="l">
      {editable && !keyEnabled && (
        <Alert type="info">
          KMS rotates the key material of enabled keys only. Enable the key to change its rotation.
        </Alert>
      )}
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button disabled={!canChange} onClick={() => setOpenModal('edit')}>
                Edit
              </Button>
            }
          >
            Automatic key rotation
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Key rotation', value: rotation.enabled ? 'Enabled' : 'Disabled' },
            {
              label: 'Rotation period',
              value: rotation.enabled ? formatDays(rotation.periodInDays) : '-',
            },
            {
              label: 'Next rotation date',
              value: rotation.enabled ? formatKmsDateTime(rotation.nextRotationDate) : '-',
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Rotate the key material of this key now, whether or not automatic rotation is on."
            actions={
              <Button disabled={!canChange || inProgress} onClick={() => setOpenModal('rotateNow')}>
                Rotate now
              </Button>
            }
          >
            On-demand key rotation
          </Header>
        }
      >
        {inProgress ? (
          <Alert type="info">
            On-demand rotation in progress, started{' '}
            {formatKmsDateTime(rotation.onDemandRotationStartDate)}.
          </Alert>
        ) : (
          <Box color="text-body-secondary">No on-demand rotation in progress.</Box>
        )}
      </Container>
      <Table
        items={rotation.rotations}
        columnDefinitions={ROTATION_COLUMNS}
        variant="container"
        ariaLabels={{ tableLabel: 'Key rotations' }}
        header={
          <Header variant="h2" counter={`(${rotation.rotations.length})`}>
            Key rotations
          </Header>
        }
        empty={
          <EmptyState
            title="No key rotations"
            description="This key's key material has not been rotated."
          />
        }
      />
      {openModal === 'edit' && (
        <EditRotationModal keyId={keyId} rotation={rotation} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'rotateNow' && (
        <RotateNowModal keyId={keyId} onDismiss={() => setOpenModal(null)} />
      )}
    </SpaceBetween>
  );
}
