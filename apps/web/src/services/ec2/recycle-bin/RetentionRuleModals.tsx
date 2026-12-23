import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormModal } from '../components/FormModal';
import { ElbTagsModal } from '../load-balancers/ElbTags';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { recycleBinApi, type RetentionRule } from './recycle-bin-api';
import { formatDays, ruleName } from './recycle-bin-format';
import { useDeleteRetentionRule, useRetentionRuleMutation } from './recycle-bin-queries';
import {
  LOCK_ACKNOWLEDGEMENT_ERROR,
  MIN_UNLOCK_DELAY_DAYS,
  validateUnlockDelay,
} from './retention-rule-form';
import { RuleLockFields } from './RuleLockFields';

interface RuleModalProps {
  rule: RetentionRule;
  onDismiss: () => void;
}

export function LockRuleModal({ rule, onDismiss }: RuleModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [days, setDays] = useState(String(rule.unlockDelayDays ?? MIN_UNLOCK_DELAY_DAYS));
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const lock = useRetentionRuleMutation(() => recycleBinApi.lockRule(rule.ruleId, Number(days)));
  const delayError = validateUnlockDelay(days);
  const acknowledgementError = isAcknowledged ? undefined : LOCK_ACKNOWLEDGEMENT_ERROR;

  function submit(): void {
    setHasSubmitted(true);
    if (delayError || acknowledgementError) return;
    lock.mutate(undefined, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully locked retention rule ${ruleName(rule)}.`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to lock the retention rule'),
    });
  }

  return (
    <FormModal
      header="Lock retention rule"
      saveLabel="Lock"
      saving={lock.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <RuleLockFields
        resourceType={rule.resourceType}
        unlockDelayDays={days}
        onUnlockDelayDaysChange={setDays}
        isUnlockDelayFixed={rule.lockState === 'pending_unlock'}
        isAcknowledged={isAcknowledged}
        onAcknowledgedChange={setIsAcknowledged}
        unlockDelayError={hasSubmitted ? delayError : undefined}
        acknowledgementError={hasSubmitted ? acknowledgementError : undefined}
      />
    </FormModal>
  );
}

export function UnlockRuleModal({ rule, onDismiss }: RuleModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const unlock = useRetentionRuleMutation(() => recycleBinApi.unlockRule(rule.ruleId));
  return (
    <FormModal
      header="Unlock retention rule"
      saveLabel="Unlock"
      saving={unlock.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        unlock.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully started to unlock retention rule ${ruleName(rule)}.`,
            });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to unlock the retention rule'),
        })
      }
    >
      The unlock delay period of {formatDays(rule.unlockDelayDays)} starts now. The rule stays
      locked until it ends, and only then can be changed or deleted.
    </FormModal>
  );
}

export function RuleTagsModal({ rule, onDismiss }: RuleModalProps) {
  const save = useRetentionRuleMutation((tags: Ec2Tag[]) =>
    recycleBinApi.setTags(rule.ruleId, tags),
  );
  return <ElbTagsModal tags={rule.tags} onSave={save.mutateAsync} onDismiss={onDismiss} />;
}

export function DeleteRuleModal({
  rule,
  onDismiss,
  onDeleted,
}: RuleModalProps & { onDeleted?: () => void }) {
  const deletion = useDeleteRetentionRule();
  return (
    <DeleteResourceModal
      resourceType="retention rule"
      name={ruleName(rule)}
      deletion={deletion}
      variables={rule.ruleId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Resources that are in the Recycle Bin already stay there until their retention period ends.
    </DeleteResourceModal>
  );
}
