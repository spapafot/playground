import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import {
  type DateTimeValue,
  fromIso,
  isDateTimeComplete,
  utcToIso,
} from '../../../components/date-time-value';
import { DateTimeField } from '../../../components/DateTimeField';
import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { parseWholeNumber } from '../../../utils/duration';
import {
  canChange,
  countError,
  END_ITEMS,
  type EndChoice,
  endDateError,
} from './reservations-format';
import { useCancelCapacityReservation, useModifyCapacityReservation } from './reservations-queries';
import type { CapacityReservation, ModifyCapacityReservationInput } from './reservations-types';

interface ReservationModalProps {
  reservation: CapacityReservation;
  onDismiss: () => void;
}

/** Saves only what the user changed. Mount it only while it is open. */
export function ModifyCapacityReservationModal({ reservation, onDismiss }: ReservationModalProps) {
  const { notify } = useNotifications();
  // The page reads the reservation again meanwhile; the changes count from what the dialog showed
  const [loaded] = useState(() => ({
    capacity: String(reservation.capacityPerZone),
    ends: (reservation.endDate ? 'limited' : 'unlimited') as EndChoice,
    endDate: fromIso(reservation.endDate),
  }));
  const [capacity, setCapacity] = useState(loaded.capacity);
  const [ends, setEnds] = useState(loaded.ends);
  const [endDate, setEndDate] = useState<DateTimeValue>(loaded.endDate);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const modify = useModifyCapacityReservation(reservation.id);

  const hasNewCapacity = capacity.trim() !== loaded.capacity;
  const hasNewEnd =
    ends !== loaded.ends ||
    (ends === 'limited' &&
      (endDate.date !== loaded.endDate.date || endDate.time !== loaded.endDate.time));
  const newEndDate = ends === 'limited' && isDateTimeComplete(endDate) ? utcToIso(endDate) : null;
  const errors = {
    capacity: hasNewCapacity ? countError(capacity) : null,
    endDate: hasNewEnd && ends === 'limited' ? endDateError(newEndDate, new Date()) : null,
  };

  function save(): void {
    setHasSubmitted(true);
    if (errors.capacity || errors.endDate) return;
    if (!hasNewCapacity && !hasNewEnd) {
      onDismiss();
      return;
    }
    const change: ModifyCapacityReservationInput = {
      ...(hasNewCapacity && { capacityPerZone: parseWholeNumber(capacity) ?? undefined }),
      ...(hasNewEnd && { endDate: newEndDate }),
    };
    modify.mutate(change, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully modified ${reservation.name}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Modify capacity reservation"
      saving={modify.isPending}
      error={dialogFailure(modify.error, 'Failed to modify the capacity reservation')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="DB capacity reservation name">
          <Box>{reservation.name}</Box>
        </FormField>
        <FormField
          label="Reserved capacity per AZ"
          description="Enter the number of capacity reservations you need per availability zone."
          controlId="modify-capacity"
          errorText={hasSubmitted ? errors.capacity : null}
        >
          <Input
            controlId="modify-capacity"
            type="number"
            inputMode="numeric"
            value={capacity}
            onChange={({ detail }) => setCapacity(detail.value)}
          />
        </FormField>
        <FormField label="Capacity reservation ends">
          <RadioGroup
            ariaLabel="Capacity reservation ends"
            value={ends}
            items={END_ITEMS}
            onChange={({ detail }) => setEnds(detail.value as EndChoice)}
          />
        </FormField>
        {ends === 'limited' && (
          <DateTimeField
            label="End date and time"
            constraintText="The time zone is UTC."
            value={endDate}
            errorText={hasSubmitted ? errors.endDate : null}
            onChange={setEndDate}
          />
        )}
      </SpaceBetween>
    </FormModal>
  );
}

function CancelCapacityReservationModal({ reservation, onDismiss }: ReservationModalProps) {
  const { notify } = useNotifications();
  const cancel = useCancelCapacityReservation();
  const failure = dialogFailure(cancel.error, 'Failed to cancel the capacity reservation');

  function confirm(): void {
    cancel.mutate(reservation.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully cancelled ${reservation.name}.` });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header="Cancel capacity reservation"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Keep
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={cancel.isPending} onClick={confirm}>
                Cancel reservation
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Are you sure that you want to cancel the capacity reservation <b>{reservation.name}</b>?
          Its capacity is released, and the reservation cannot be used again.
        </Box>
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </Modal>
  );
}

type ReservationAction = 'modify' | 'cancel';

/** The Actions menu of the list and of the details page, and the dialog that is open. */
export function useCapacityReservationActions(reservation: CapacityReservation | undefined): {
  items: ButtonDropdownProps.Items;
  open: (action: string) => void;
  modal: ReactNode;
} {
  // The dialog keeps the reservation it was opened for, whatever the list selects later
  const [opened, setOpened] = useState<{
    action: ReservationAction;
    reservation: CapacityReservation;
  } | null>(null);
  const isFixed = !reservation || !canChange(reservation);
  const Dialog =
    opened?.action === 'modify' ? ModifyCapacityReservationModal : CancelCapacityReservationModal;

  return {
    items: [
      { id: 'modify', text: 'Modify', disabled: isFixed },
      { id: 'cancel', text: 'Cancel reservation', disabled: isFixed },
    ],
    open: (action) => {
      if (reservation) setOpened({ action: action as ReservationAction, reservation });
    },
    modal: opened && <Dialog reservation={opened.reservation} onDismiss={() => setOpened(null)} />,
  };
}
