import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useRedriveExecutions } from '../stepfunctions-queries';
import { executionsText } from './executions-text';

interface RedriveExecutionsModalProps {
  stateMachineName: string;
  executionNames: readonly string[];
  onDismiss: () => void;
}

/** Mount it only while it is open. Built without a capture. */
export function RedriveExecutionsModal({
  stateMachineName,
  executionNames,
  onDismiss,
}: RedriveExecutionsModalProps) {
  const { notify } = useNotifications();
  const redrive = useRedriveExecutions(stateMachineName, executionNames);

  function save(): void {
    redrive.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Redrove ${executionsText(executionNames)}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Redrive"
      saveLabel="Redrive execution"
      saving={redrive.isPending}
      error={dialogFailure(redrive.error, 'Failed to redrive the execution')}
      onSave={save}
      onDismiss={onDismiss}
    >
      Redrive {executionsText(executionNames)}? It continues from the step that did not succeed,
      with the same input and the definition that it was started with. Steps that succeeded before
      it do not run again. A Parallel or Map state that did not succeed starts again with all its
      branches or items.
    </FormModal>
  );
}
