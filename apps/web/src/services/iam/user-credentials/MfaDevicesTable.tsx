import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatDateWithAge } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { type MfaCodeValues, MfaCodeFields, validateMfaCodes } from './MfaCodeFields';
import type { MfaDevice } from './user-credentials-api';
import { useMfaDevices, useRemoveMfaDevice, useResyncMfaDevice } from './user-credentials-queries';

/** IAM allows 8 MFA devices per user. */
export const MAX_MFA_DEVICES = 8;
const MFA_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa.html';
const HTTP_FORBIDDEN = 403;

type MfaAction = 'remove' | 'resync';

interface MfaModalProps {
  userName: string;
  device: MfaDevice;
  onDismiss: () => void;
}

function RemoveMfaDeviceModal({ userName, device, onDismiss }: MfaModalProps) {
  const { notify } = useNotifications();
  const removeDevice = useRemoveMfaDevice(userName);

  function remove(): void {
    removeDevice.mutate(device.serialNumber, {
      onSuccess: () => {
        notify({ type: 'success', content: `MFA device ${device.deviceName} removed.` });
        onDismiss();
      },
    });
  }

  return (
    <ConfirmModal
      title="Remove MFA device?"
      confirmLabel="Remove"
      loading={removeDevice.isPending}
      error={dialogFailure(removeDevice.error, 'Failed to remove the MFA device')}
      onConfirm={remove}
      onDismiss={onDismiss}
    >
      Remove <b>{device.deviceName}</b> from {userName}? The user can no longer sign in with codes
      from this device.
    </ConfirmModal>
  );
}

function ResyncMfaDeviceModal({ userName, device, onDismiss }: MfaModalProps) {
  const { notify } = useNotifications();
  const resyncDevice = useResyncMfaDevice(userName);
  const [codes, setCodes] = useState<MfaCodeValues>({ code1: '', code2: '' });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [rejectedMessage, setRejectedMessage] = useState<string | null>(null);
  const errors = isSubmitted ? validateMfaCodes(codes) : {};

  function resync(): void {
    setIsSubmitted(true);
    if (Object.keys(validateMfaCodes(codes)).length > 0) return;
    resyncDevice.mutate(
      {
        serialNumber: device.serialNumber,
        authenticationCode1: codes.code1.trim(),
        authenticationCode2: codes.code2.trim(),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `MFA device ${device.deviceName} resynchronized.` });
          onDismiss();
        },
        onError: (error) => {
          if (error.status === HTTP_FORBIDDEN) setRejectedMessage(error.message);
        },
      },
    );
  }

  return (
    <ConfirmModal
      title="Resync MFA device"
      confirmLabel="Resync"
      loading={resyncDevice.isPending}
      error={
        resyncDevice.error?.status === HTTP_FORBIDDEN
          ? undefined
          : dialogFailure(resyncDevice.error, 'Failed to resynchronize the MFA device')
      }
      onConfirm={resync}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          Type two consecutive codes from <b>{device.deviceName}</b>.
        </Box>
        <MfaCodeFields
          values={codes}
          errors={{ ...errors, code2: errors.code2 ?? rejectedMessage ?? undefined }}
          onChange={(changes) => {
            setRejectedMessage(null);
            setCodes((current) => ({ ...current, ...changes }));
          }}
        />
      </SpaceBetween>
    </ConfirmModal>
  );
}

/** "Multi-factor authentication (MFA)" of the Security credentials tab. */
export function MfaDevicesTable({ userName }: { userName: string }) {
  const navigate = useNavigate();
  const { data: devices = [], error, isPending, refetch } = useMfaDevices(userName);
  const [selectedSerial, setSelectedSerial] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<{ action: MfaAction; device: MfaDevice } | null>(null);
  const selectedDevice = devices.find((device) => device.serialNumber === selectedSerial);
  const assignButton = (
    <Button
      disabled={devices.length >= MAX_MFA_DEVICES}
      onClick={() => navigate(iamPaths.assignMfaDevice(userName))}
    >
      Assign MFA device
    </Button>
  );

  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="MFA devices"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        variant="container"
        items={devices}
        loading={isPending}
        loadingText="Loading MFA devices"
        trackBy="serialNumber"
        selectionType="single"
        selectedItems={selectedDevice ? [selectedDevice] : []}
        onSelectionChange={({ detail }) =>
          setSelectedSerial(detail.selectedItems[0]?.serialNumber ?? null)
        }
        ariaLabels={{
          selectionGroupLabel: 'MFA device selection',
          itemSelectionLabel: (_selection, device) => `Select ${device.deviceName}`,
          tableLabel: 'MFA devices',
        }}
        header={
          <Header
            counter={`(${devices.length})`}
            description={
              <>
                Use MFA to increase the security of your AWS environment. Signing in with MFA
                requires an authentication code from an MFA device. Each user can have a maximum of
                8 MFA devices assigned.{' '}
                <Link external href={MFA_DOCUMENTATION_URL} variant="primary" fontSize="inherit">
                  Learn more
                </Link>
              </>
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selectedDevice}
                  onClick={() =>
                    selectedDevice && setOpenModal({ action: 'remove', device: selectedDevice })
                  }
                >
                  Remove
                </Button>
                <Button
                  disabled={!selectedDevice}
                  onClick={() =>
                    selectedDevice && setOpenModal({ action: 'resync', device: selectedDevice })
                  }
                >
                  Resync
                </Button>
                {assignButton}
              </SpaceBetween>
            }
          >
            Multi-factor authentication (MFA)
          </Header>
        }
        columnDefinitions={[
          { id: 'type', header: 'Type', cell: (device) => device.type },
          {
            id: 'identifier',
            header: 'Identifier',
            cell: (device) => device.serialNumber,
            isRowHeader: true,
          },
          {
            id: 'createdOn',
            header: 'Created on',
            cell: (device) => formatDateWithAge(device.enableDate),
          },
        ]}
        empty={
          <SpaceBetween size="s" alignItems="center">
            <Box color="text-body-secondary">
              No MFA devices. Assign an MFA device to improve the security of your AWS environment
            </Box>
            {assignButton}
          </SpaceBetween>
        }
      />
      {openModal?.action === 'remove' && (
        <RemoveMfaDeviceModal
          userName={userName}
          device={openModal.device}
          onDismiss={() => {
            setOpenModal(null);
            setSelectedSerial(null);
          }}
        />
      )}
      {openModal?.action === 'resync' && (
        <ResyncMfaDeviceModal
          userName={userName}
          device={openModal.device}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </SpaceBetween>
  );
}
