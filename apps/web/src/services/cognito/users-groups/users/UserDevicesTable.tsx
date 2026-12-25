import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatCognitoDateTime } from '../../cognito-format';
import { findSelectedRow } from '../../selected-row';
import { formatValue } from '../user-format';
import { useSetDeviceRemembered, useUserDevices } from '../users-groups-queries';
import type { UserDevice } from '../users-groups-types';
import { ForgetDeviceModal } from './ForgetDeviceModal';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserDevice>[] = [
  { id: 'deviceKey', header: 'Device key', cell: (device) => device.deviceKey, isRowHeader: true },
  { id: 'deviceName', header: 'Device name', cell: (device) => formatValue(device.deviceName) },
  {
    id: 'isRemembered',
    header: 'Remembered',
    cell: (device) => (device.isRemembered ? 'Yes' : 'No'),
  },
  {
    id: 'lastAuthenticated',
    header: 'Last signed in',
    cell: (device) => formatCognitoDateTime(device.lastAuthenticatedDate),
  },
  {
    id: 'createdDate',
    header: 'Created time',
    cell: (device) => formatCognitoDateTime(device.createdDate),
  },
];

/**
 * The devices of a user, built without a capture. Only shown when the pool tracks devices:
 * AdminListDevices fails otherwise.
 */
export function UserDevicesTable({ poolId, userName }: { poolId: string; userName: string }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const devices = useUserDevices(poolId, userName);
  const setRemembered = useSetDeviceRemembered(poolId, userName);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [forgettingDevice, setForgettingDevice] = useState<UserDevice | null>(null);
  const { items, actions, collectionProps } = useCollection(devices.data ?? [], {
    selection: { trackBy: 'deviceKey' },
  });
  const selectedDevice = findSelectedRow(devices.data, collectionProps.selectedItems, 'deviceKey');

  function changeStatus(device: UserDevice): void {
    const isRemembered = !device.isRemembered;
    const label = device.deviceName ?? device.deviceKey;
    setRemembered.mutate(
      { deviceKey: device.deviceKey, isRemembered },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: isRemembered
              ? `Device ${label} is now remembered.`
              : `Device ${label} is no longer remembered.`,
          }),
        onError: (error) => reportError(error, `Failed to update device ${label}`),
      },
    );
  }

  if (devices.error) {
    return (
      <ResourceErrorAlert
        error={devices.error}
        resourceLabel="devices"
        onRetry={() => void devices.refetch()}
      />
    );
  }
  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="container"
        selectionType="single"
        trackBy="deviceKey"
        wrapLines
        loading={devices.isPending}
        loadingText="Loading devices"
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, device) =>
            `Select ${device.deviceName ?? device.deviceKey}`,
          tableLabel: 'Devices',
        }}
        empty={
          <EmptyState title="No devices" description="Cognito has no device of this user yet." />
        }
        header={
          <Header
            variant="h2"
            counter={`(${devices.data?.length ?? 0})`}
            info={<InfoLink topic="Devices" />}
            description="A user can sign in on a remembered device without multi-factor authentication when the user pool allows it."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selectedDevice}
                  loading={setRemembered.isPending}
                  onClick={() => selectedDevice && changeStatus(selectedDevice)}
                >
                  {selectedDevice?.isRemembered ? 'Do not remember' : 'Remember'}
                </Button>
                <Button
                  disabled={!selectedDevice}
                  onClick={() => setForgettingDevice(selectedDevice ?? null)}
                >
                  Forget
                </Button>
              </SpaceBetween>
            }
          >
            Devices
          </Header>
        }
      />
      {forgettingDevice && (
        <ForgetDeviceModal
          poolId={poolId}
          userName={userName}
          device={forgettingDevice}
          onDismiss={() => setForgettingDevice(null)}
          onForgotten={() => {
            setForgettingDevice(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </>
  );
}
