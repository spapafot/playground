import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';
import { useState, type ReactNode } from 'react';

import { ManageTagsModal } from '../components/ManageTagsModal';
import { reservationActions } from './capacity-reservation-rules';
import type { CapacityReservationSummary } from './capacity-reservation-types';
import {
  CancelCapacityReservationModal,
  InterruptibleCapacityModal,
  ModifyCapacityReservationModal,
  MoveCapacityModal,
  SplitCapacityReservationModal,
} from './CapacityReservationModals';

type ReservationAction = 'modify' | 'split' | 'move' | 'interruptible' | 'cancel' | 'tags';

const MODALS = {
  modify: ModifyCapacityReservationModal,
  split: SplitCapacityReservationModal,
  move: MoveCapacityModal,
  interruptible: InterruptibleCapacityModal,
  cancel: CancelCapacityReservationModal,
} as const;

/** The Actions menu of the list and of the detail page, and the dialog that is open. */
export function useReservationActions(reservation: CapacityReservationSummary | undefined): {
  items: ButtonDropdownProps.Items;
  open: (action: string) => void;
  modal: ReactNode;
} {
  // The dialog keeps the reservation it was opened for, whatever the list selects later
  const [opened, setOpened] = useState<{
    action: ReservationAction;
    reservation: CapacityReservationSummary;
  } | null>(null);
  const allowed = reservation ? reservationActions(reservation) : null;
  const close = () => setOpened(null);

  let modal: ReactNode = null;
  if (opened?.action === 'tags') {
    modal = (
      <ManageTagsModal
        resourceId={opened.reservation.capacityReservationId}
        tags={opened.reservation.tags}
        invalidates={['capacity-reservations']}
        onDismiss={close}
      />
    );
  } else if (opened) {
    const Modal = MODALS[opened.action];
    modal = <Modal reservation={opened.reservation} onDismiss={close} />;
  }

  return {
    items: [
      { id: 'modify', text: 'Edit', disabled: !allowed?.canModify },
      {
        id: 'capacity',
        text: 'Manage capacity',
        items: [
          { id: 'split', text: 'Split', disabled: !allowed?.canSplit },
          { id: 'move', text: 'Move', disabled: !allowed?.canMove },
          {
            id: 'interruptible',
            text: 'Manage interruptible capacity',
            disabled: !allowed?.canLend,
          },
        ],
      },
      { id: 'cancel', text: 'Cancel reservation', disabled: !allowed?.canCancel },
      { id: 'tags', text: 'Manage tags', disabled: !reservation },
    ],
    open: (action) => {
      if (reservation) setOpened({ action: action as ReservationAction, reservation });
    },
    modal,
  };
}
