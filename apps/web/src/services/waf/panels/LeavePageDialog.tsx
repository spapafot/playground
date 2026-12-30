import { ConfirmModal } from '../components/ConfirmModal';

interface LeavePageDialogProps {
  onLeave: () => void;
  onStay: () => void;
}

/** The question before input is lost that was not saved. */
export function LeavePageDialog({ onLeave, onStay }: LeavePageDialogProps) {
  return (
    <ConfirmModal title="Leave page" confirmLabel="Leave" onConfirm={onLeave} onDismiss={onStay}>
      Are you sure that you want to leave the current page? The changes that you made won&apos;t be
      saved.
    </ConfirmModal>
  );
}
