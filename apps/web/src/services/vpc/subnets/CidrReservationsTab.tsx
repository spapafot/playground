import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../../ec2/ec2-format';
import { BlocksTable } from '../components/BlocksTable';
import { vpcPaths } from '../vpc-paths';
import { formatReservationType, type IpVersion } from './cidr-reservations';
import { useCidrReservations } from './subnets-queries';
import type { CidrReservation } from './subnet-types';

/** The columns of the tab and of Edit CIDR reservations. */
export const RESERVATION_COLUMNS: TableProps.ColumnDefinition<CidrReservation>[] = [
  {
    id: 'cidr',
    header: 'CIDR',
    cell: (reservation) => reservation.cidrBlock,
    isRowHeader: true,
  },
  { id: 'id', header: 'Reservation ID', cell: (reservation) => reservation.reservationId },
  {
    id: 'type',
    header: 'Reservation type',
    cell: (reservation) => formatReservationType(reservation.reservationType),
  },
  {
    id: 'description',
    header: 'Description',
    cell: (reservation) => formatValue(reservation.description),
  },
];

/** The table texts of one address family. */
export const RESERVATION_TABLES: Readonly<
  Record<IpVersion, { title: string; emptyTitle: string; emptyDescription: string }>
> = {
  ipv4: {
    title: 'IPv4 CIDR reservations',
    emptyTitle: 'No IPv4 CIDR reservations',
    emptyDescription: 'This subnet reserves no IPv4 addresses.',
  },
  ipv6: {
    title: 'IPv6 CIDR reservations',
    emptyTitle: 'No IPv6 CIDR reservations',
    emptyDescription: 'This subnet reserves no IPv6 addresses.',
  },
};

export function CidrReservationsTab({ subnetId }: { subnetId: string }) {
  const navigate = useNavigate();
  const reservations = useCidrReservations(subnetId);
  if (reservations.error) {
    return (
      <ResourceErrorAlert
        error={reservations.error}
        resourceLabel="CIDR reservations"
        onRetry={() => void reservations.refetch()}
      />
    );
  }
  const table = (ipVersion: IpVersion) => ({
    ...RESERVATION_TABLES[ipVersion],
    blocks: (reservations.data ?? []).filter((item) => item.ipVersion === ipVersion),
    columns: RESERVATION_COLUMNS,
    getKey: (reservation: CidrReservation) => reservation.reservationId,
    loading: reservations.isPending,
  });
  return (
    <SpaceBetween size="l">
      <BlocksTable
        {...table('ipv4')}
        actions={
          <Button onClick={() => navigate(vpcPaths.editCidrReservations(subnetId))}>
            Edit CIDR reservations
          </Button>
        }
      />
      <BlocksTable {...table('ipv6')} />
    </SpaceBetween>
  );
}
