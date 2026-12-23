import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { canHoldInstance, type ReservationNeeds } from './capacity-reservation-rules';
import type { CapacityReservationSummary } from './capacity-reservation-types';
import { useCapacityReservations } from './capacity-reservations-queries';

function toOption(reservation: CapacityReservationSummary): SelectProps.Option {
  const { capacityReservationId, name, instanceType, platform, availabilityZone } = reservation;
  return {
    value: capacityReservationId,
    label: name ? `${name} (${capacityReservationId})` : capacityReservationId,
    description: `${instanceType}, ${platform}, ${availabilityZone}`,
    tags: [`${reservation.availableInstanceCount} of ${reservation.totalInstanceCount} available`],
  };
}

interface CapacityReservationSelectProps {
  controlId: string;
  needs: ReservationNeeds;
  selectedId: string | null;
  onChange: (capacityReservationId: string) => void;
  errorText?: string;
}

/** "Capacity Reservation ID": the reservations that can hold the instance. */
export function CapacityReservationSelect({
  controlId,
  needs,
  selectedId,
  onChange,
  errorText,
}: CapacityReservationSelectProps) {
  const reservations = useCapacityReservations();
  const options = (reservations.data ?? [])
    .filter((reservation) => canHoldInstance(reservation, needs))
    .map(toOption);
  // The current choice stays visible, also when it no longer fits
  const selected = selectedId
    ? (options.find((option) => option.value === selectedId) ?? {
        value: selectedId,
        label: selectedId,
      })
    : null;
  let statusType: SelectProps['statusType'] = 'finished';
  if (reservations.isPending) statusType = 'loading';
  else if (reservations.error) statusType = 'error';
  return (
    <FormField
      label="Capacity Reservation ID"
      description="The active reservations with free capacity that match the instance."
      controlId={controlId}
      errorText={errorText}
    >
      <Select
        controlId={controlId}
        filteringType="auto"
        placeholder="Select a Capacity Reservation"
        empty="No matching Capacity Reservations"
        statusType={statusType}
        loadingText="Loading Capacity Reservations"
        errorText={reservations.error?.message}
        options={options}
        selectedOption={selected}
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
