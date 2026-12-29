import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications } from '../../../shell/notifications';
import { getJsonErrorText } from '../../../utils/json';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import { useStartExecution, useStartSyncExecution } from '../stepfunctions-queries';
import type { StartExecutionInput } from '../stepfunctions-types';
import { ExecutionInputField } from './ExecutionInputField';
import { SyncExecutionResult } from './SyncExecutionResult';

const NAME_PATTERN = /^[\w-]{1,80}$/;
const NAME_RULE =
  'Must be 1-80 characters. Can use alphanumeric characters, dashes, or underscores.';
const DEFAULT_INPUT = '{}';
const DEFAULT_SOURCE = 'latest revision';

export interface StartExecutionTarget {
  stateMachineName: string;
  isExpress: boolean;
  /** Set for the group that takes the logs of an Express state machine. */
  logGroupName?: string | null;
  /** The version or alias to start, or nothing for the latest revision. */
  qualifier?: { value: string; label: string };
  /** The input of an execution to start again. */
  input?: string;
}

interface StartExecutionModalProps {
  target: StartExecutionTarget;
  onDismiss: () => void;
}

/**
 * Mount it only while it is open. A Standard state machine leads to the page of the execution. An
 * Express one has no such page, so the dialog waits for the result and shows it.
 */
export function StartExecutionModal({ target, onDismiss }: StartExecutionModalProps) {
  const { stateMachineName, isExpress, logGroupName, qualifier } = target;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const start = useStartExecution(stateMachineName);
  const startSync = useStartSyncExecution(stateMachineName);
  const [name, setName] = useState<string>(() => crypto.randomUUID());
  const [input, setInput] = useState(target.input ?? DEFAULT_INPUT);
  const [opensNewTab, setOpensNewTab] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const isPending = start.isPending || startSync.isPending;
  const nameError = NAME_PATTERN.test(name) ? undefined : NAME_RULE;
  const inputError = getJsonErrorText(input);
  const failure = dialogFailure(start.error ?? startSync.error, 'Failed to start the execution');

  function startStandard(values: StartExecutionInput): void {
    start.mutate(values, {
      onSuccess: (execution) => {
        const href = stepFunctionsPaths.execution(stateMachineName, execution.name);
        notify({ type: 'success', content: 'Execution started successfully' });
        onDismiss();
        if (opensNewTab) window.open(href, '_blank', 'noopener');
        else void navigate(href);
      },
    });
  }

  function submit(): void {
    setHasSubmitted(true);
    if (nameError || inputError) return;
    const values = { name, input: input.trim() || DEFAULT_INPUT, qualifier: qualifier?.value };
    if (isExpress) startSync.mutate(values);
    else startStandard(values);
  }

  if (startSync.data) {
    return (
      <SyncExecutionResult
        stateMachineName={stateMachineName}
        execution={startSync.data}
        logGroupName={logGroupName ?? null}
        onStartAgain={() => {
          startSync.reset();
          setName(crypto.randomUUID());
        }}
        onDismiss={onDismiss}
      />
    );
  }

  return (
    <Modal
      visible
      size="large"
      header="Start execution"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <SpaceBetween size="xs">
          {!isExpress && (
            <Checkbox
              checked={opensNewTab}
              onChange={({ detail }) => setOpensNewTab(detail.checked)}
            >
              Open in a new browser tab
            </Checkbox>
          )}
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={onDismiss}>
                Cancel
              </Button>
              <DoubleClickGuard>
                <Button variant="primary" loading={isPending} onClick={submit}>
                  Start execution
                </Button>
              </DoubleClickGuard>
            </SpaceBetween>
          </Box>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="m">
        <FormField
          label="Name"
          constraintText={NAME_RULE}
          errorText={hasSubmitted ? nameError : undefined}
          stretch
        >
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <ExecutionInputField
          value={input}
          onChange={setInput}
          fileName={`${stateMachineName}-input.json`}
        />
        <StatusIndicator type="info">
          Start execution with {qualifier?.label ?? DEFAULT_SOURCE}
        </StatusIndicator>
        {isExpress && (
          <Box color="text-body-secondary">
            Step Functions keeps no list of the executions of an Express state machine. This dialog
            waits for the result, which can take up to 5 minutes, and shows it.
          </Box>
        )}
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </Modal>
  );
}
