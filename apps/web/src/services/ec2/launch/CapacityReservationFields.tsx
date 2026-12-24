import type { SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CapacityReservationSelect } from '../capacity-reservations/CapacityReservationSelect';
import {
  purchasingOptionOf,
  reservationNeedsOf,
  type PurchasingOption,
  type ReservationChoice,
} from './launch-advanced';
import { ChoiceField, type LaunchSectionProps } from './launch-fields';

const TARGET_OPTION: SelectProps.Option = {
  value: 'target',
  label: 'Specify Capacity Reservation',
  description: 'Runs in the reservation you select',
};
const ON_DEMAND_OPTIONS: SelectProps.Option[] = [
  { value: 'none', label: 'None', description: 'Never runs in a Capacity Reservation' },
  {
    value: 'open',
    label: 'Open',
    description: 'Runs in any open reservation that matches, or else On-Demand',
  },
  TARGET_OPTION,
];
const OPTIONS: Readonly<Record<PurchasingOption, SelectProps.Option[]>> = {
  none: ON_DEMAND_OPTIONS,
  spot: [],
  'capacity-block': [TARGET_OPTION],
  'interruptible-capacity-reservation': [TARGET_OPTION],
};

interface CapacityReservationFieldsProps extends LaunchSectionProps {
  /** The platform of the chosen AMI, which the reservation must have too. */
  platform: string | null;
}

/** "Capacity reservation", with the reservation to choose once one is to be specified. */
export function CapacityReservationFields({
  mode,
  draft,
  onChange,
  errors,
  platform,
}: CapacityReservationFieldsProps) {
  const isSpot = draft.spot !== null;
  const needsTarget = mode === 'launch' && draft.reservedMarket !== null;
  return (
    <SpaceBetween size="s">
      <ChoiceField
        mode={mode}
        label="Capacity reservation"
        controlId="launch-capacity-reservation"
        value={needsTarget ? 'target' : draft.reservationChoice}
        options={OPTIONS[purchasingOptionOf(draft)]}
        disabled={isSpot || needsTarget}
        constraintText={isSpot ? 'Spot Instances do not run in Capacity Reservations.' : undefined}
        onChange={(value) =>
          onChange({
            reservationChoice: value as ReservationChoice | null,
            capacityReservationId: null,
          })
        }
      />
      {(needsTarget || draft.reservationChoice === 'target') && (
        <CapacityReservationSelect
          controlId="launch-capacity-reservation-id"
          needs={reservationNeedsOf(draft, platform)}
          selectedId={draft.capacityReservationId}
          errorText={errors.capacityReservation}
          onChange={(capacityReservationId) =>
            onChange({ reservationChoice: 'target', capacityReservationId })
          }
        />
      )}
    </SpaceBetween>
  );
}
