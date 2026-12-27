import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useNotifications } from '../../../shell/notifications';
import { agentCorePaths } from '../agentcore-paths';
import { updateFailure } from '../components/update-failure';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { optimizationsPaths } from './optimizations-paths';
import { useDeleteAbTest, useUpdateAbTest } from './optimizations-queries';
import type { AbTest, AbTestExecutionStatus } from './optimizations-types';

interface ExecutionAction {
  label: string;
  executionStatus: AbTestExecutionStatus;
  /** The result, for the message. */
  result: string;
  /** When the action makes sense. The emulator takes each one in every status. */
  from: readonly AbTestExecutionStatus[];
}

const EXECUTION_ACTIONS: readonly ExecutionAction[] = [
  {
    label: 'Start',
    executionStatus: 'RUNNING',
    result: 'started',
    from: ['NOT_STARTED', 'PAUSED', 'STOPPED'],
  },
  { label: 'Pause', executionStatus: 'PAUSED', result: 'paused', from: ['RUNNING'] },
  { label: 'Stop', executionStatus: 'STOPPED', result: 'stopped', from: ['RUNNING', 'PAUSED'] },
];

/** Built without a capture: the actions on the page of one A/B test. */
export function AbTestActions({ test }: { test: AbTest }) {
  const { id, name, executionStatus } = test;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateAbTest = useUpdateAbTest(id);
  const deleteAbTest = useDeleteAbTest();
  const [isDeleting, setIsDeleting] = useState(false);
  const isBusy = isSettling(test.status) || updateAbTest.isPending;
  const disabledReason = isBusy ? NO_CHANGE_WHILE_SETTLING : undefined;

  function run({ executionStatus: next, result }: ExecutionAction): void {
    updateAbTest.mutate(
      { executionStatus: next, loaded: { executionStatus } },
      {
        onSuccess: () => notify({ type: 'success', content: `A/B test ${name} ${result}.` }),
        onError: (error) => notify(updateFailure(error, `A/B test ${name}`)),
      },
    );
  }

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        {EXECUTION_ACTIONS.map((action) => (
          <DoubleClickGuard key={action.label}>
            <Button
              disabled={isBusy || !executionStatus || !action.from.includes(executionStatus)}
              disabledReason={disabledReason}
              onClick={() => run(action)}
            >
              {action.label}
            </Button>
          </DoubleClickGuard>
        ))}
        <Button
          disabled={isBusy}
          disabledReason={disabledReason}
          onClick={() => navigate(optimizationsPaths.editAbTest(id))}
        >
          Edit
        </Button>
        <Button
          disabled={isBusy}
          disabledReason={disabledReason}
          onClick={() => setIsDeleting(true)}
        >
          Delete
        </Button>
      </SpaceBetween>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="A/B test"
          name={name}
          deletion={deleteAbTest}
          variables={id}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(agentCorePaths.optimizations)}
        />
      )}
    </>
  );
}
