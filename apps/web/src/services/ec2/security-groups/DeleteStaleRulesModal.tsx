import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { ActionModal } from '../network-interfaces/ActionModal';
import { formatPortRange, formatRuleSource, ruleTypeOf } from './security-group-rules';
import { useDeleteStaleRules } from './security-groups-queries';
import type { StaleRule } from './security-group-types';

interface DeleteStaleRulesModalProps {
  rules: readonly StaleRule[];
  onDismiss: () => void;
}

function describeRule(rule: StaleRule): string {
  const preposition = rule.direction === 'inbound' ? 'from' : 'to';
  const ports = formatPortRange(rule);
  return `${ruleTypeOf(rule).label} (${ports}) ${preposition} ${formatRuleSource(rule)}, in ${rule.groupName}`;
}

/** Confirms "Delete stale rules"; mount it only while it is open. */
export function DeleteStaleRulesModal({ rules, onDismiss }: DeleteStaleRulesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteRules = useDeleteStaleRules();

  function confirmDelete(): void {
    deleteRules.mutate(rules, {
      onSuccess: ({ succeeded, failures }) => {
        const count = succeeded.reduce((total, batch) => total + batch.ruleIds.length, 0);
        if (count > 0) {
          notify({
            type: 'success',
            content:
              count === 1
                ? 'Successfully deleted 1 stale rule'
                : `Successfully deleted ${count} stale rules`,
          });
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to delete stale rules of security group ${item.groupId}`);
        }
      },
      onError: (error) => reportError(error, 'Failed to delete stale rules'),
      onSettled: onDismiss,
    });
  }

  return (
    <ActionModal
      header={rules.length === 1 ? 'Delete stale rule?' : `Delete ${rules.length} stale rules?`}
      confirmLabel="Delete"
      loading={deleteRules.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">
          The rules are removed from their security groups. They no longer allow any traffic.
        </Box>
        <ul>
          {rules.map((rule) => (
            <li key={rule.ruleId}>
              <b>{rule.ruleId}</b> - {describeRule(rule)}
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </ActionModal>
  );
}
