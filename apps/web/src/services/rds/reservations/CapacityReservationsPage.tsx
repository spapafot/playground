import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useCapacityReservationActions } from './capacity-reservation-actions';
import { hasEnded } from './reservations-format';
import { useCapacityReservations } from './reservations-queries';
import type { CapacityReservation } from './reservations-types';

const ANY = '';
const ANY_ENGINE: SelectProps.Option = { value: ANY, label: 'Any engine' };
const ANY_CLASS: SelectProps.Option = { value: ANY, label: 'Any class' };

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<CapacityReservation>[] = [
  {
    id: 'id',
    header: 'ID',
    cell: ({ id }) => <RouterLink href={rdsPaths.capacityReservation(id)}>{id}</RouterLink>,
    sortingField: 'id',
    minWidth: 300,
  },
  {
    id: 'name',
    header: 'Name',
    cell: (reservation) => reservation.name,
    sortingField: 'name',
    isRowHeader: true,
    minWidth: 240,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (reservation) => <RdsStatusIndicator status={reservation.state} />,
    sortingField: 'state',
    minWidth: 130,
  },
  {
    id: 'engine',
    header: 'Engine',
    cell: (reservation) => formatEngine(reservation.engine),
    sortingField: 'engine',
    minWidth: 160,
  },
  {
    id: 'instanceClass',
    header: 'DB instance class',
    cell: (reservation) => reservation.instanceClass,
    sortingField: 'instanceClass',
    minWidth: 170,
  },
  {
    id: 'capacity',
    header: 'Reserved capacity per AZ',
    cell: (reservation) => reservation.capacityPerZone,
    sortingField: 'capacityPerZone',
    minWidth: 210,
  },
  {
    id: 'startDate',
    header: 'Start date',
    // Without a start date the reservation began when it was created
    cell: (reservation) => formatDateTime(reservation.startDate ?? reservation.createdTime),
    sortingComparator: (left, right) =>
      (left.startDate ?? left.createdTime ?? '').localeCompare(
        right.startDate ?? right.createdTime ?? '',
      ),
    minWidth: 220,
  },
  {
    id: 'endDate',
    header: 'End date',
    cell: (reservation) => formatDateTime(reservation.endDate),
    sortingField: 'endDate',
    minWidth: 220,
  },
];

function toOptions(
  any: SelectProps.Option,
  values: readonly string[],
  labelOf: (value: string) => string,
): SelectProps.Option[] {
  return [any, ...[...new Set(values)].sort().map((value) => ({ value, label: labelOf(value) }))];
}

function ListActions({ selected }: { selected: CapacityReservation | undefined }) {
  const navigate = useNavigate();
  const actions = useCapacityReservationActions(selected);
  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <ButtonDropdown items={actions.items} onItemClick={({ detail }) => actions.open(detail.id)}>
          Actions
        </ButtonDropdown>
        <Button variant="primary" onClick={() => navigate(rdsPaths.createCapacityReservation)}>
          Create capacity reservation
        </Button>
      </SpaceBetween>
      {actions.modal}
    </>
  );
}

/** The labels come from a saved page of the empty list. */
export function CapacityReservationsPage() {
  const navigate = useNavigate();
  const reservations = useCapacityReservations();
  const [engine, setEngine] = useState<SelectProps.Option>(ANY_ENGINE);
  const [instanceClass, setInstanceClass] = useState<SelectProps.Option>(ANY_CLASS);
  const [showsEnded, setShowsEnded] = useState(false);

  const all = reservations.data ?? [];
  const shown = reservations.data?.filter(
    (reservation) =>
      (showsEnded || !hasEnded(reservation)) &&
      (engine.value === ANY || reservation.engine === engine.value) &&
      (instanceClass.value === ANY || reservation.instanceClass === instanceClass.value),
  );

  return (
    <ResourceTable
      title="Capacity reservations"
      info={<InfoLink topic="Capacity reservations" />}
      description="Reserved capacity offers discounted provisioned capacity for your database. Reserve capacity that matches your database engine configuration to save on your monthly bill."
      query={{ ...reservations, data: shown }}
      columnDefinitions={COLUMN_DEFINITIONS}
      isSelectable
      getKey={({ id }) => id}
      getName={({ name }) => name}
      getSearchTexts={(reservation) => [
        reservation.id,
        reservation.name,
        reservation.state,
        formatEngine(reservation.engine),
        reservation.instanceClass,
        ...reservation.zones.map((zone) => zone.availabilityZone),
      ]}
      emptyTitle="No resources"
      emptyDescription="No resources to display"
      emptyAction={
        <Button onClick={() => navigate(rdsPaths.createCapacityReservation)}>
          Create capacity reservation
        </Button>
      }
      renderActions={(selected) => <ListActions selected={selected} />}
      filters={
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <Select
            inlineLabelText="Filter engine"
            ariaLabel="Filter by engine"
            options={toOptions(
              ANY_ENGINE,
              all.map((reservation) => reservation.engine),
              formatEngine,
            )}
            selectedOption={engine}
            onChange={({ detail }) => setEngine(detail.selectedOption)}
          />
          <Select
            inlineLabelText="Filter class"
            ariaLabel="Filter by instance class"
            options={toOptions(
              ANY_CLASS,
              all.map((reservation) => reservation.instanceClass),
              (value) => value,
            )}
            selectedOption={instanceClass}
            onChange={({ detail }) => setInstanceClass(detail.selectedOption)}
          />
          <Toggle checked={showsEnded} onChange={({ detail }) => setShowsEnded(detail.checked)}>
            Show &apos;Cancelled/Expired&apos; reservations
          </Toggle>
        </SpaceBetween>
      }
    />
  );
}
