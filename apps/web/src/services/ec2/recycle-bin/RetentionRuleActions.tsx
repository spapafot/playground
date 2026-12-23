import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ec2Paths } from '../ec2-paths';
import type { RetentionRule } from './recycle-bin-api';
import { coversEveryResource } from './recycle-bin-format';
import {
  DeleteRuleModal,
  LockRuleModal,
  RuleTagsModal,
  UnlockRuleModal,
} from './RetentionRuleModals';

type ModalId = 'lock' | 'unlock' | 'tags' | 'delete';

const LOCKED_REASON = 'Unlock the rule first, and wait for its unlock delay period.';
const UNLOCKING_REASON = 'The unlock delay period of the rule has not ended.';

function lockedReason(rule: RetentionRule): string | undefined {
  if (rule.lockState === 'locked') return LOCKED_REASON;
  return rule.lockState === 'pending_unlock' ? UNLOCKING_REASON : undefined;
}

function lockDisabledReason(rule: RetentionRule): string | undefined {
  return coversEveryResource(rule) && rule.excludeResourceTags.length === 0
    ? undefined
    : 'Only a rule that applies to all resources, without exclusion tags, can be locked.';
}

function menuItems(rule: RetentionRule): ButtonDropdownProps.Items {
  const guarded = (reason: string | undefined) => ({
    disabled: reason !== undefined,
    disabledReason: reason,
  });
  return [
    { id: 'edit', text: 'Edit retention rule', ...guarded(lockedReason(rule)) },
    rule.lockState === 'unlocked'
      ? { id: 'lock', text: 'Lock retention rule', ...guarded(lockDisabledReason(rule)) }
      : {
          id: 'unlock',
          text: 'Unlock retention rule',
          ...guarded(rule.lockState === 'pending_unlock' ? UNLOCKING_REASON : undefined),
        },
    { id: 'tags', text: 'Manage tags' },
    { id: 'delete', text: 'Delete retention rule', ...guarded(lockedReason(rule)) },
  ];
}

interface RetentionRuleActionsProps {
  /** The rule of the page or the selected row; without one the menu is off. */
  rule: RetentionRule | undefined;
  onDeleted?: () => void;
}

/** "Actions" of a retention rule, on its page and on the list. */
export function RetentionRuleActions({ rule, onDeleted }: RetentionRuleActionsProps) {
  const navigate = useNavigate();
  // The rule is kept with the dialog: a refreshed list can drop the row while the dialog is open
  const [open, setOpen] = useState<{ modal: ModalId; rule: RetentionRule } | null>(null);
  const close = () => setOpen(null);

  function run(actionId: string): void {
    if (!rule) return;
    if (actionId === 'edit') navigate(ec2Paths.editRetentionRule(rule.ruleId));
    else setOpen({ modal: actionId as ModalId, rule });
  }

  return (
    <>
      <ButtonDropdown
        ariaLabel="Actions for the retention rule"
        disabled={!rule}
        items={rule ? menuItems(rule) : []}
        onItemClick={({ detail }) => run(detail.id)}
      >
        Actions
      </ButtonDropdown>
      {open?.modal === 'lock' && <LockRuleModal rule={open.rule} onDismiss={close} />}
      {open?.modal === 'unlock' && <UnlockRuleModal rule={open.rule} onDismiss={close} />}
      {open?.modal === 'tags' && <RuleTagsModal rule={open.rule} onDismiss={close} />}
      {open?.modal === 'delete' && (
        <DeleteRuleModal rule={open.rule} onDismiss={close} onDeleted={onDeleted} />
      )}
    </>
  );
}
