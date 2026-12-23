import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatListDate, formatValue } from '../ec2-format';
import { eligibilityLabel, reservationTypeLabel } from './capacity-reservation-rules';
import type { CapacityReservationSummary } from './capacity-reservation-types';
import { capacityReservationPaths } from './capacity-reservations-paths';
import { useCapacityReservations } from './capacity-reservations-queries';
import { useReservationActions } from './use-reservation-actions';

function ReservationListActions({
  selected,
}: {
  selected: CapacityReservationSummary | undefined;
}) {
  const navigate = useNavigate();
  const actions = useReservationActions(selected);
  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <ButtonDropdown items={actions.items} onItemClick={({ detail }) => actions.open(detail.id)}>
          Actions
        </ButtonDropdown>
        <Button onClick={() => navigate(capacityReservationPaths.purchaseBlock)}>
          Purchase Capacity Blocks for ML
        </Button>
        <Button variant="primary" onClick={() => navigate(capacityReservationPaths.create)}>
          Create Capacity Reservation
        </Button>
      </SpaceBetween>
      {actions.modal}
    </>
  );
}

/** By name, then the newest first. Cancelled reservations stay listed, so unnamed ones go last. */
function compareNames(a: CapacityReservationSummary, b: CapacityReservationSummary): number {
  if (a.name && b.name) return a.name.localeCompare(b.name);
  if (a.name || b.name) return a.name ? -1 : 1;
  return (b.createDate ?? '').localeCompare(a.createDate ?? '');
}

export function CapacityReservationListPage() {
  const navigate = useNavigate();
  const reservations = useCapacityReservations();

  return (
    <ResourceTable
      title="Capacity Reservations"
      query={reservations}
      info={<InfoLink topic="Capacity Reservations" />}
      isSelectable
      getKey={(reservation) => reservation.capacityReservationId}
      getName={(reservation) => reservation.capacityReservationId}
      getSearchTexts={(reservation) =>
        [
          reservation.name,
          reservation.capacityReservationId,
          reservation.instanceType,
          reservation.platform,
          reservation.availabilityZone,
          reservation.state,
          reservation.fleetId,
          ...reservation.tags.flatMap((tag) => [tag.key, tag.value]),
        ].filter((text): text is string => Boolean(text))
      }
      emptyTitle="No Capacity Reservations"
      emptyDescription="You do not have any Capacity Reservations in this Region."
      emptyAction={
        <Button onClick={() => navigate(capacityReservationPaths.create)}>
          Create Capacity Reservation
        </Button>
      }
      renderActions={(selected) => <ReservationListActions selected={selected} />}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (reservation) => formatValue(reservation.name),
          sortingComparator: compareNames,
          minWidth: 160,
        },
        {
          id: 'id',
          header: 'Capacity Reservation ID',
          cell: (reservation) => (
            <RouterLink href={capacityReservationPaths.detail(reservation.capacityReservationId)}>
              {reservation.capacityReservationId}
            </RouterLink>
          ),
          sortingField: 'capacityReservationId',
          isRowHeader: true,
          minWidth: 220,
        },
        {
          id: 'type',
          header: 'Reservation type',
          cell: reservationTypeLabel,
        },
        {
          id: 'state',
          header: 'State',
          cell: (reservation) => <Ec2StateIndicator state={reservation.state} />,
          sortingField: 'state',
          minWidth: 130,
        },
        {
          id: 'instanceType',
          header: 'Instance type',
          cell: (reservation) => formatValue(reservation.instanceType),
          sortingField: 'instanceType',
        },
        {
          id: 'total',
          header: 'Total capacity',
          cell: (reservation) => reservation.totalInstanceCount,
          sortingField: 'totalInstanceCount',
        },
        {
          id: 'available',
          header: 'Available capacity',
          cell: (reservation) => reservation.availableInstanceCount,
          sortingField: 'availableInstanceCount',
        },
        {
          id: 'zone',
          header: 'Availability Zone',
          cell: (reservation) => formatValue(reservation.availabilityZone),
          sortingField: 'availabilityZone',
          minWidth: 160,
        },
        {
          id: 'platform',
          header: 'Platform',
          cell: (reservation) => formatValue(reservation.platform),
          sortingField: 'platform',
          minWidth: 160,
        },
        {
          id: 'tenancy',
          header: 'Tenancy',
          cell: (reservation) => formatValue(reservation.tenancy),
        },
        {
          id: 'eligibility',
          header: 'Instance eligibility',
          cell: (reservation) => eligibilityLabel(reservation.instanceMatchCriteria),
        },
        {
          id: 'start',
          header: 'Start date',
          cell: (reservation) => formatListDate(reservation.startDate),
          sortingField: 'startDate',
          minWidth: 160,
        },
        {
          id: 'end',
          header: 'End date',
          cell: (reservation) => formatListDate(reservation.endDate),
          sortingField: 'endDate',
          minWidth: 160,
        },
        {
          id: 'fleet',
          header: 'Capacity Reservation Fleet ID',
          cell: (reservation) => formatValue(reservation.fleetId),
        },
      ]}
    />
  );
}
