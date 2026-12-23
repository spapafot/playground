import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import ProgressBar from '@cloudscape-design/components/progress-bar';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatListDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  eligibilityLabel,
  reservationTypeLabel,
  usedInstanceCount,
} from './capacity-reservation-rules';
import type { CapacityReservationDetail } from './capacity-reservation-types';
import { capacityReservationPaths } from './capacity-reservations-paths';
import { useCapacityReservation } from './capacity-reservations-queries';
import { useReservationActions } from './use-reservation-actions';

const SUMMARY_COLUMNS = 4;
const PERCENT = 100;

function ReservationSummary({ reservation }: { reservation: CapacityReservationDetail }) {
  const { commitment } = reservation;
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Capacity Reservation details" />}>
          Capacity Reservation details
        </Header>
      }
    >
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          {
            label: 'Capacity Reservation ID',
            value: (
              <CopyableValue
                label="Capacity Reservation ID"
                value={reservation.capacityReservationId}
              />
            ),
          },
          { label: 'Name', value: formatValue(reservation.name) },
          { label: 'State', value: <Ec2StateIndicator state={reservation.state} /> },
          { label: 'Reservation type', value: reservationTypeLabel(reservation) },
          { label: 'Instance type', value: formatValue(reservation.instanceType) },
          { label: 'Platform', value: formatValue(reservation.platform) },
          {
            label: 'Availability Zone',
            value: reservation.availabilityZone
              ? `${reservation.availabilityZone} (${formatValue(reservation.availabilityZoneId)})`
              : MISSING_VALUE,
          },
          { label: 'Tenancy', value: formatValue(reservation.tenancy) },
          {
            label: 'Instance eligibility',
            value: eligibilityLabel(reservation.instanceMatchCriteria),
          },
          { label: 'Start date', value: formatDetailDate(reservation.startDate) },
          {
            label: 'End date',
            value: reservation.endDate ? formatDetailDate(reservation.endDate) : 'Manually',
          },
          {
            label: 'Commitment ends',
            value: formatDetailDate(commitment?.endDate),
          },
          { label: 'Created', value: formatDetailDate(reservation.createDate) },
          { label: 'Capacity Block ID', value: formatValue(reservation.capacityBlockId) },
          { label: 'Capacity Reservation Fleet ID', value: formatValue(reservation.fleetId) },
          {
            label: 'Capacity Reservation ARN',
            value: reservation.arn ? (
              <CopyableValue label="Capacity Reservation ARN" value={reservation.arn} />
            ) : (
              MISSING_VALUE
            ),
          },
        ]}
      />
    </Container>
  );
}

/** The other half of an interruptible allocation: where the capacity went, or came from. */
function linkedReservationItem({
  interruptibleAllocation: allocation,
  sourceCapacityReservationId: sourceId,
}: CapacityReservationDetail): KeyValuePairsProps.Pair {
  if (sourceId) {
    return {
      label: 'Source Capacity Reservation',
      value: <RouterLink href={capacityReservationPaths.detail(sourceId)}>{sourceId}</RouterLink>,
    };
  }
  const linkedId = allocation?.capacityReservationId;
  return {
    label: 'Interruptible capacity',
    value: linkedId ? (
      <span>
        {allocation.instanceCount} in{' '}
        <RouterLink href={capacityReservationPaths.detail(linkedId)}>{linkedId}</RouterLink>
      </span>
    ) : (
      MISSING_VALUE
    ),
  };
}

function ReservationUsage({ reservation }: { reservation: CapacityReservationDetail }) {
  const { totalInstanceCount: total, availableInstanceCount: available, instances } = reservation;
  const used = usedInstanceCount(reservation);
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Capacity" />}>
            Capacity
          </Header>
        }
      >
        <SpaceBetween size="l">
          <KeyValuePairs
            columns={SUMMARY_COLUMNS}
            items={[
              { label: 'Total capacity', value: total },
              { label: 'Available capacity', value: available },
              { label: 'Used capacity', value: used },
              linkedReservationItem(reservation),
            ]}
          />
          <ProgressBar
            label="Capacity in use"
            value={total > 0 ? (used / total) * PERCENT : 0}
            additionalInfo={`${used} of ${total} instances`}
          />
        </SpaceBetween>
      </Container>
      <Table
        items={instances}
        trackBy="instanceId"
        header={
          <Header variant="h2" counter={`(${instances.length})`}>
            Instances
          </Header>
        }
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (instance) => formatValue(instance.name) },
          {
            id: 'id',
            header: 'Instance ID',
            cell: (instance) => (
              <RouterLink href={ec2Paths.instance(instance.instanceId)}>
                {instance.instanceId}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'state',
            header: 'Instance state',
            cell: (instance) => <Ec2StateIndicator state={instance.state} />,
          },
          {
            id: 'launchTime',
            header: 'Launch time',
            cell: (instance) => formatListDate(instance.launchTime),
          },
        ]}
        empty={<EmptyState title="No instances" description="No instance uses this reservation." />}
      />
    </SpaceBetween>
  );
}

export function CapacityReservationDetailPage() {
  const { capacityReservationId = '' } = useParams();
  const {
    data: reservation,
    error,
    isPending,
    isFetching,
    refetch,
  } = useCapacityReservation(capacityReservationId);
  const actions = useReservationActions(reservation);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Capacity Reservation not found"
        message={`The Capacity Reservation ${capacityReservationId} does not exist in this Region.`}
        backHref={capacityReservationPaths.list}
        backText="Back to Capacity Reservations"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Capacity Reservation" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh Capacity Reservation"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              <ButtonDropdown
                items={actions.items}
                onItemClick={({ detail }) => actions.open(detail.id)}
              >
                Actions
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          {capacityReservationId}
        </Header>
      }
    >
      {isPending && <LoadingState text="Loading Capacity Reservation" />}
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="Capacity Reservation"
          onRetry={() => void refetch()}
        />
      )}
      {reservation && (
        <SpaceBetween size="l">
          <ReservationSummary reservation={reservation} />
          <ReservationUsage reservation={reservation} />
          <TagsTable
            tags={Object.fromEntries(reservation.tags.map((tag) => [tag.key, tag.value]))}
            actions={<Button onClick={() => actions.open('tags')}>Manage tags</Button>}
          />
        </SpaceBetween>
      )}
      {actions.modal}
    </ContentLayout>
  );
}
