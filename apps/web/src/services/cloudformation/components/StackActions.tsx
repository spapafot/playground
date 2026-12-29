import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useFollowLink } from '../../../components/RouterLink';
import { useReportError } from '../../../shell/notifications';
import { cloudformationPaths } from '../cloudformation-paths';
import { useDetectDrift } from '../cloudformation-queries';
import type { StackSummary } from '../cloudformation-types';
import { CancelUpdateModal } from '../dialogs/CancelUpdateModal';
import { ContinueRollbackModal } from '../dialogs/ContinueRollbackModal';
import { DeleteStackModal } from '../dialogs/DeleteStackModal';
import { RollBackModal } from '../dialogs/RollBackModal';
import { TerminationProtectionModal } from '../dialogs/TerminationProtectionModal';
import {
  canCancelUpdate,
  canContinueRollback,
  canRollBack,
  deleteBlocker,
  driftBlocker,
  terminationProtectionBlocker,
  updateBlocker,
} from '../stack-status';

const DIALOGS = {
  delete: DeleteStackModal,
  protection: TerminationProtectionModal,
  'cancel-update': CancelUpdateModal,
  'continue-rollback': ContinueRollbackModal,
  'roll-back': RollBackModal,
} as const;
type DialogId = keyof typeof DIALOGS;

interface StackActionsProps {
  /** Without a stack, only "Create stack" can be used. */
  stack: StackSummary | undefined;
  /** An operation of the stack has begun, so there are new events to look at. */
  onStarted?: () => void;
}

function menuItem(id: string, text: string, blocker: string | null): ButtonDropdownProps.Item {
  return blocker === null ? { id, text } : { id, text, disabled: true, disabledReason: blocker };
}

/** The buttons and menus of a stack with their dialogs, in the list and on the stack's page. */
export function StackActions({ stack, onStarted }: StackActionsProps) {
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const reportError = useReportError();
  // The stack of the open dialog: the refreshed list can drop its row
  const [dialog, setDialog] = useState<{ id: DialogId; stack: StackSummary } | null>(null);
  const detectDrift = useDetectDrift(stack?.id ?? '');
  const updateReason = stack ? updateBlocker(stack) : null;
  const deleteReason = stack ? deleteBlocker(stack) : null;

  function startDriftDetection(stackId: string): void {
    detectDrift.mutate(undefined, {
      onSuccess: ({ id }) => navigate(cloudformationPaths.drift(stackId, id)),
      onError: (error) => reportError(error, 'Failed to detect drift'),
    });
  }

  function runAction(id: string): void {
    if (!stack) return;
    switch (id) {
      case 'change-set':
        navigate(cloudformationPaths.createChangeSet(stack.id));
        break;
      case 'direct-update':
        navigate(cloudformationPaths.updateStack(stack.id));
        break;
      case 'drift-results':
        navigate(cloudformationPaths.drift(stack.id));
        break;
      case 'detect-drift':
        startDriftDetection(stack.id);
        break;
      default:
        setDialog({ id: id as DialogId, stack });
    }
  }

  const Dialog = dialog && DIALOGS[dialog.id];
  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          disabled={!stack || deleteReason !== null}
          disabledReason={deleteReason ?? undefined}
          onClick={() => runAction('delete')}
        >
          Delete stack
        </Button>
        <ButtonDropdown
          disabled={!stack || updateReason !== null}
          disabledReason={updateReason ?? undefined}
          items={[
            { id: 'change-set', text: 'Create a change set' },
            { id: 'direct-update', text: 'Make a direct update' },
          ]}
          onItemClick={({ detail }) => runAction(detail.id)}
        >
          Update stack
        </ButtonDropdown>
        <ButtonDropdown
          disabled={!stack}
          loading={detectDrift.isPending}
          items={
            stack
              ? [
                  menuItem(
                    'protection',
                    'Edit termination protection',
                    terminationProtectionBlocker(stack),
                  ),
                  menuItem('drift-results', 'View drift results', null),
                  menuItem('detect-drift', 'Detect drift', driftBlocker(stack)),
                  menuItem('change-set', 'Create a change set', updateReason),
                  menuItem(
                    'cancel-update',
                    'Cancel update stack',
                    canCancelUpdate(stack) ? null : 'The stack is not being updated.',
                  ),
                  menuItem(
                    'continue-rollback',
                    'Continue update rollback',
                    canContinueRollback(stack)
                      ? null
                      : 'Only for a stack in the status UPDATE_ROLLBACK_FAILED.',
                  ),
                  menuItem(
                    'roll-back',
                    'Roll back stack',
                    canRollBack(stack)
                      ? null
                      : 'Only for a stack in the status CREATE_FAILED or UPDATE_FAILED.',
                  ),
                ]
              : []
          }
          onItemClick={({ detail }) => runAction(detail.id)}
        >
          Stack actions
        </ButtonDropdown>
        <Button href={cloudformationPaths.createStack} onFollow={followLink}>
          Create stack
        </Button>
      </SpaceBetween>
      {dialog && Dialog && (
        <Dialog stack={dialog.stack} onDismiss={() => setDialog(null)} onStarted={onStarted} />
      )}
    </>
  );
}
