import Alert from '@cloudscape-design/components/alert';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { toTagMap } from '../../../utils/tags';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useCapacityReservationActions } from './capacity-reservation-actions';
import { hasEnded } from './reservations-format';
import { useCapacityReservation } from './reservations-queries';

/** Built without a capture, from console conventions. */
export function CapacityReservationDetailsPage() {
  const { id = '' } = useParams();
  const { data: reservation, error, isPending, refetch } = useCapacityReservation(id);
  const actions = useCapacityReservationActions(reservation);

  if (isPending) return <LoadingState text="Loading capacity reservation" />;
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Capacity reservation not found"
        message={`The capacity reservation ${id} does not exist.`}
        backHref={rdsPaths.capacityReservations}
        backText="Go to Capacity reservations"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="capacity reservation"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <ButtonDropdown
            items={actions.items}
            onItemClick={({ detail }) => actions.open(detail.id)}
          >
            Actions
          </ButtonDropdown>
        }
      >
        {reservation.name}
      </Header>
      {!hasEnded(reservation) && (
        <Alert type="info">
          The emulator keeps the reservation, but DB instances do not use its capacity.
        </Alert>
      )}
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'ID', value: <CopyableValue label="ID" value={reservation.id} /> },
            { label: 'Name', value: reservation.name },
            { label: 'Status', value: <RdsStatusIndicator status={reservation.state} /> },
            { label: 'Engine', value: formatEngine(reservation.engine) },
            { label: 'License model', value: reservation.licenseModel ?? EMPTY_VALUE },
            { label: 'DB instance class', value: reservation.instanceClass },
            { label: 'Reserved capacity per AZ', value: reservation.capacityPerZone },
            { label: 'Created', value: formatDateTime(reservation.createdTime) },
            {
              label: 'Start date',
              value: formatDateTime(reservation.startDate ?? reservation.createdTime),
            },
            {
              label: 'End date',
              value: reservation.endDate ? formatDateTime(reservation.endDate) : 'Manually',
            },
            { label: 'Commitment ends', value: formatDateTime(reservation.commitmentEndDate) },
            {
              label: 'ARN',
              value: reservation.arn ? (
                <CopyableValue label="ARN" value={reservation.arn} />
              ) : (
                EMPTY_VALUE
              ),
            },
          ]}
        />
      </Container>
      <Table
        items={reservation.zones}
        trackBy="availabilityZone"
        ariaLabels={{ tableLabel: 'Availability Zones' }}
        header={<Header counter={`(${reservation.zones.length})`}>Availability Zones</Header>}
        columnDefinitions={[
          {
            id: 'zone',
            header: 'Availability Zone',
            cell: (zone) => zone.availabilityZone,
            isRowHeader: true,
          },
          {
            id: 'reserved',
            header: 'Reserved capacity',
            cell: () => reservation.capacityPerZone,
          },
          {
            id: 'available',
            header: 'Available capacity',
            cell: (zone) => zone.availableCapacity,
          },
        ]}
      />
      <TagsTable
        tags={toTagMap(reservation.tags)}
        emptyDescription="This capacity reservation has no tags."
      />
      {actions.modal}
    </SpaceBetween>
  );
}
