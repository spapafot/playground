import { DeleteDialog } from '../components/DeleteDialog';
import { useDeleteWafResource } from '../waf-queries';
import type { WafKey } from '../waf-types';

interface DeleteRuleGroupDialogProps {
  ruleGroup: WafKey;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** WAF refuses it while a web ACL uses the group, and the dialog shows that. */
export function DeleteRuleGroupDialog({
  ruleGroup,
  onDismiss,
  onDeleted,
}: DeleteRuleGroupDialogProps) {
  const deletion = useDeleteWafResource('rule-groups');
  return (
    <DeleteDialog
      resourceType="rule group"
      name={ruleGroup.name}
      deletion={deletion}
      variables={ruleGroup}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    />
  );
}
