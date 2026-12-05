import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteRules } from '../eventbridge-queries';
import type { RuleBatchResult, RuleRef } from '../eventbridge-types';

const CONFIRMATION_TEXT = 'delete';

interface DeleteRulesModalProps {
  rules: RuleRef[];
  onDismiss: () => void;
  /** Called after the request finished, with the rules that were deleted. */
  onDeleted: (deletedRules: RuleRef[]) => void;
}

function formatDeletedMessage(deletedRules: RuleRef[]): string {
  const [onlyRule] = deletedRules;
  if (deletedRules.length === 1 && onlyRule) {
    return `Rule ${onlyRule.name} was deleted.`;
  }
  return `${deletedRules.length} rules were deleted.`;
}

/** Typed confirmation for deleting one or more rules. Mount it only while it is open. */
export function DeleteRulesModal({ rules, onDismiss, onDeleted }: DeleteRulesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteRules = useDeleteRules();
  const title = rules.length === 1 ? 'Delete rule' : `Delete ${rules.length} rules`;

  function reportResult(result: RuleBatchResult): void {
    if (result.succeeded.length > 0) {
      notify({ type: 'success', content: formatDeletedMessage(result.succeeded) });
    }
    if (result.failed.length > 0) {
      const ruleWord = result.failed.length === 1 ? 'rule' : 'rules';
      notify({
        type: 'error',
        header: `Failed to delete ${result.failed.length} ${ruleWord}`,
        content: (
          <ul className="playground-eventbridge-name-list">
            {result.failed.map((failure) => (
              <li key={`${failure.rule.eventBusName}/${failure.rule.name}`}>
                {failure.rule.name}: {failure.message}
              </li>
            ))}
          </ul>
        ),
      });
    }
  }

  function confirmDelete(): void {
    deleteRules.mutate(rules, {
      onSuccess: (result) => {
        reportResult(result);
        onDeleted(result.succeeded);
      },
      onError: (error) => reportError(error, 'Failed to delete rules'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={title}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}".`}
      confirmLabel="Delete"
      loading={deleteRules.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="xs">
        {rules.length === 1 ? (
          <Box variant="span">
            Delete rule <b>{rules[0]?.name}</b>?
          </Box>
        ) : (
          <div>
            Delete these rules?
            <ul className="playground-eventbridge-name-list">
              {rules.map((rule) => (
                <li key={`${rule.eventBusName}/${rule.name}`}>
                  <b>{rule.name}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Box variant="span">This action can&apos;t be undone.</Box>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
