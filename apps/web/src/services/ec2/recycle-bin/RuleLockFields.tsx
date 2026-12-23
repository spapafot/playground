import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { RecycleBinResourceType } from '../ec2-paths';
import { RESOURCE_TYPES } from './recycle-bin-format';
import { MAX_UNLOCK_DELAY_DAYS, MIN_UNLOCK_DELAY_DAYS } from './retention-rule-form';

interface RuleLockFieldsProps {
  resourceType: RecycleBinResourceType;
  unlockDelayDays: string;
  onUnlockDelayDaysChange: (days: string) => void;
  /** A rule that is unlocking keeps the delay it has. */
  isUnlockDelayFixed?: boolean;
  isAcknowledged: boolean;
  onAcknowledgedChange: (isAcknowledged: boolean) => void;
  unlockDelayError?: string;
  acknowledgementError?: string;
}

/** The unlock delay of a lock, and what the lock means, which has to be confirmed. */
export function RuleLockFields({
  resourceType,
  unlockDelayDays,
  onUnlockDelayDaysChange,
  isUnlockDelayFixed = false,
  isAcknowledged,
  onAcknowledgedChange,
  unlockDelayError,
  acknowledgementError,
}: RuleLockFieldsProps) {
  const { plural } = RESOURCE_TYPES[resourceType];
  return (
    <SpaceBetween size="m">
      <FormField
        label="Unlock delay period (days)"
        controlId="unlock-delay-days"
        description="How long the rule stays locked after somebody unlocks it."
        constraintText={`${MIN_UNLOCK_DELAY_DAYS}-${MAX_UNLOCK_DELAY_DAYS} days`}
        errorText={unlockDelayError}
      >
        <Input
          controlId="unlock-delay-days"
          type="number"
          inputMode="numeric"
          disabled={isUnlockDelayFixed}
          value={unlockDelayDays}
          onChange={({ detail }) => onUnlockDelayDaysChange(detail.value)}
        />
      </FormField>
      <Alert
        type="warning"
        header={`A locked rule cannot be deleted for at least ${MIN_UNLOCK_DELAY_DAYS} days`}
      >
        <SpaceBetween size="s">
          <div>
            Nobody can change or delete a locked rule. You have to unlock it first and then wait for
            the unlock delay period. Until then, all {plural} that are deleted go to the Recycle
            Bin. Only an emulator that starts again without its state loses the rule sooner.
          </div>
          <FormField errorText={acknowledgementError}>
            <Checkbox
              checked={isAcknowledged}
              onChange={({ detail }) => onAcknowledgedChange(detail.checked)}
            >
              I understand that this rule cannot be changed or deleted for at least{' '}
              {MIN_UNLOCK_DELAY_DAYS} days.
            </Checkbox>
          </FormField>
        </SpaceBetween>
      </Alert>
    </SpaceBetween>
  );
}
