import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useStopExecutions } from '../stepfunctions-queries';
import { executionsText } from './executions-text';

const MAX_ERROR_LENGTH = 256;
const MAX_CAUSE_LENGTH = 32_768;

interface StopExecutionsModalProps {
  stateMachineName: string;
  executionNames: readonly string[];
  onDismiss: () => void;
}

/** Mount it only while it is open. Built without a capture. */
export function StopExecutionsModal({
  stateMachineName,
  executionNames,
  onDismiss,
}: StopExecutionsModalProps) {
  const { notify } = useNotifications();
  const stop = useStopExecutions(stateMachineName, executionNames);
  const [error, setError] = useState('');
  const [cause, setCause] = useState('');
  const isErrorTooLong = error.length > MAX_ERROR_LENGTH;
  const isCauseTooLong = cause.length > MAX_CAUSE_LENGTH;

  function save(): void {
    if (isErrorTooLong || isCauseTooLong) return;
    stop.mutate(
      { error: error || undefined, cause: cause || undefined },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Stopped ${executionsText(executionNames)}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Stop execution"
      saveLabel="Stop execution"
      saving={stop.isPending}
      error={dialogFailure(stop.error, 'Failed to stop the execution')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <div>Stop {executionsText(executionNames)}? States that run now are canceled.</div>
        <FormField
          label={
            <>
              Error - <i>optional</i>
            </>
          }
          description="The error code of the stopped execution."
          errorText={isErrorTooLong && `Use up to ${MAX_ERROR_LENGTH} characters.`}
        >
          <Input value={error} onChange={({ detail }) => setError(detail.value)} />
        </FormField>
        <FormField
          label={
            <>
              Cause - <i>optional</i>
            </>
          }
          description="Why you stop the execution."
          errorText={isCauseTooLong && `Use up to ${MAX_CAUSE_LENGTH} characters.`}
        >
          <Textarea value={cause} onChange={({ detail }) => setCause(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
