import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatCognitoDateTime } from '../../cognito-format';
import { formatValue } from '../user-format';
import { useUserDevices } from '../users-groups-queries';
import type { UserDevice } from '../users-groups-types';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserDevice>[] = [
  { id: 'deviceKey', header: 'Device key', cell: (device) => device.deviceKey, isRowHeader: true },
  { id: 'deviceName', header: 'Device name', cell: (device) => formatValue(device.deviceName) },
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
 * The remembered devices, built without a capture. Only shown when the pool tracks devices:
 * AdminListDevices fails otherwise.
 */
export function UserDevicesTable({ poolId, userName }: { poolId: string; userName: string }) {
  const devices = useUserDevices(poolId, userName);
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
    <Table
      items={devices.data ?? []}
      columnDefinitions={COLUMN_DEFINITIONS}
      variant="container"
      loading={devices.isPending}
      loadingText="Loading devices"
      ariaLabels={{ tableLabel: 'Devices' }}
      empty={
        <EmptyState
          title="No devices"
          description="Cognito has not remembered a device for this user."
        />
      }
      header={
        <Header
          variant="h2"
          counter={`(${devices.data?.length ?? 0})`}
          info={<InfoLink topic="Devices" />}
        >
          Devices
        </Header>
      }
    />
  );
}
