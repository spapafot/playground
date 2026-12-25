import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { rdsPaths } from '../rds-paths';
import { formatRemainingDays } from './reservations-format';
import { useReservedInstances } from './reservations-queries';
import type { ReservedInstance } from './reservations-types';

const ID_COLUMN_WIDTH = 320;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ReservedInstance>[] = [
  {
    id: 'reservedInstanceId',
    header: 'Reservation ID',
    cell: ({ reservedInstanceId }) => (
      <RouterLink href={rdsPaths.reservedInstance(reservedInstanceId)}>
        {reservedInstanceId}
      </RouterLink>
    ),
    sortingField: 'reservedInstanceId',
    isRowHeader: true,
    width: ID_COLUMN_WIDTH,
  },
  {
    id: 'leaseId',
    header: 'Lease ID',
    cell: (reservation) => reservation.leaseId ?? EMPTY_VALUE,
    sortingField: 'leaseId',
    width: ID_COLUMN_WIDTH,
  },
  {
    id: 'product',
    header: 'Product',
    cell: (reservation) => reservation.productDescription,
    sortingField: 'productDescription',
    minWidth: 150,
  },
  { id: 'region', header: 'Region', cell: () => DEFAULT_REGION, minWidth: 120 },
  {
    id: 'class',
    header: 'Class',
    cell: (reservation) => reservation.instanceClass,
    sortingField: 'instanceClass',
    minWidth: 130,
  },
  {
    id: 'offeringType',
    header: 'Offering Type',
    cell: (reservation) => reservation.offeringType,
    sortingField: 'offeringType',
    minWidth: 150,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (reservation) => <RdsStatusIndicator status={reservation.state} />,
    sortingField: 'state',
    minWidth: 170,
  },
  {
    id: 'multiAz',
    header: 'Multi AZ',
    cell: (reservation) => (reservation.multiAZ ? 'Yes' : 'No'),
    minWidth: 100,
  },
  {
    id: 'startTime',
    header: 'Start date',
    cell: (reservation) => formatDateTime(reservation.startTime),
    sortingField: 'startTime',
    minWidth: 220,
  },
  {
    id: 'remainingDays',
    header: 'Remaining Days',
    cell: (reservation) => formatRemainingDays(reservation, new Date()),
    minWidth: 150,
  },
  {
    id: 'quantity',
    header: 'Quantity',
    cell: (reservation) => reservation.instanceCount,
    sortingField: 'instanceCount',
    minWidth: 110,
  },
];

/** The labels come from a saved page of the empty list. */
export function ReservedInstancesPage() {
  const reservations = useReservedInstances();
  const navigate = useNavigate();

  return (
    <ResourceTable
      title="Reserved instances"
      query={reservations}
      columnDefinitions={COLUMN_DEFINITIONS}
      getKey={({ reservedInstanceId }) => reservedInstanceId}
      getName={({ reservedInstanceId }) => reservedInstanceId}
      getSearchTexts={(reservation) => [
        reservation.reservedInstanceId,
        reservation.leaseId ?? '',
        reservation.productDescription,
        reservation.instanceClass,
        reservation.offeringType,
        reservation.state,
      ]}
      emptyTitle="No reserved instance found"
      emptyDescription=""
      renderActions={() => (
        <Button variant="primary" onClick={() => navigate(rdsPaths.purchaseReservedInstance)}>
          Purchase Reserved DB Instance
        </Button>
      )}
    />
  );
}
