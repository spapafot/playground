import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import { hasErrors, parseWholeNumber, WHOLE_NUMBER_ERROR } from './asg-forms';
import { DEFAULT_VERSION, usesNumberedVersion } from './asg-format';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type {
  AutoScalingGroupSummary,
  StartInstanceRefreshInput,
} from './auto-scaling-groups-types';
import { LaunchTemplateFields, MixedInstancesNote } from './GroupFields';
import { SecondsInput } from './TargetTrackingFields';
import { useGroupDialogChange } from './use-group-change';

const FULL_PERCENTAGE = 100;
const MAX_HEALTHY_PERCENTAGE = 200;
const DEFAULT_MIN_HEALTHY = '90';
const DEFAULT_MAX_HEALTHY = '100';

interface RefreshDraft {
  minHealthy: string;
  maxHealthy: string;
  /** Empty: the default warmup or the grace period of the group. */
  instanceWarmup: string;
  skipMatching: boolean;
  autoRollback: boolean;
  isTemplateUpdated: boolean;
  launchTemplateId: string | null;
  version: string;
}

type RefreshErrors = Partial<
  Record<'minHealthy' | 'maxHealthy' | 'instanceWarmup' | 'launchTemplateId', string>
>;

function validateRefresh(draft: RefreshDraft): RefreshErrors {
  const errors: RefreshErrors = {};
  const min = parseWholeNumber(draft.minHealthy);
  const max = parseWholeNumber(draft.maxHealthy);
  if (min === null || min > FULL_PERCENTAGE) {
    errors.minHealthy = `Enter a whole number from 0 to ${FULL_PERCENTAGE}.`;
  }
  if (max === null || max < FULL_PERCENTAGE || max > MAX_HEALTHY_PERCENTAGE) {
    errors.maxHealthy = `Enter a whole number from ${FULL_PERCENTAGE} to ${MAX_HEALTHY_PERCENTAGE}.`;
  } else if (min !== null && max - min > FULL_PERCENTAGE) {
    errors.maxHealthy = `Enter at most ${FULL_PERCENTAGE} more than the minimum.`;
  }
  if (draft.instanceWarmup.trim() !== '' && parseWholeNumber(draft.instanceWarmup) === null) {
    errors.instanceWarmup = WHOLE_NUMBER_ERROR;
  }
  if (draft.isTemplateUpdated && !draft.launchTemplateId) {
    errors.launchTemplateId = 'Choose a launch template.';
  }
  return errors;
}

/** Call after validateRefresh found no errors. */
function toRefreshInput(draft: RefreshDraft): StartInstanceRefreshInput {
  return {
    minHealthyPercentage: parseWholeNumber(draft.minHealthy) ?? 0,
    maxHealthyPercentage: parseWholeNumber(draft.maxHealthy) ?? FULL_PERCENTAGE,
    instanceWarmup: parseWholeNumber(draft.instanceWarmup) ?? undefined,
    skipMatching: draft.skipMatching,
    autoRollback: draft.autoRollback,
    launchTemplate:
      draft.isTemplateUpdated && draft.launchTemplateId
        ? { launchTemplateId: draft.launchTemplateId, version: draft.version }
        : undefined,
  };
}

interface StartInstanceRefreshModalProps {
  group: AutoScalingGroupSummary;
  onDismiss: () => void;
}

/** Replaces the instances of the group in steps, optionally with another template version. */
export function StartInstanceRefreshModal({ group, onDismiss }: StartInstanceRefreshModalProps) {
  const [draft, setDraft] = useState<RefreshDraft>({
    minHealthy: DEFAULT_MIN_HEALTHY,
    maxHealthy: DEFAULT_MAX_HEALTHY,
    instanceWarmup: '',
    skipMatching: false,
    autoRollback: false,
    isTemplateUpdated: false,
    launchTemplateId: group.launchTemplate?.launchTemplateId ?? null,
    version: group.launchTemplate?.version ?? DEFAULT_VERSION,
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (input: StartInstanceRefreshInput) =>
      autoScalingGroupsApi.startInstanceRefresh(group.name, input),
    success: `Successfully started an instance refresh of ${group.name}.`,
    failure: 'Failed to start the instance refresh',
    onDone: onDismiss,
  });
  const canRollBack = usesNumberedVersion(group);
  const found = validateRefresh(draft);
  const errors = isSubmitted ? found : {};

  function change(changes: Partial<RefreshDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  return (
    <FormModal
      header="Start instance refresh"
      size="large"
      saveLabel="Start instance refresh"
      saving={isSaving}
      error={saveError}
      onSave={() => {
        setIsSubmitted(true);
        if (!hasErrors(found)) save(toRefreshInput(draft));
      }}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={2}>
          <FormField
            label="Minimum healthy percentage"
            description="Of the desired capacity, in service during the refresh."
            errorText={errors.minHealthy}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={draft.minHealthy}
              onChange={({ detail }) => change({ minHealthy: detail.value })}
            />
          </FormField>
          <FormField
            label="Maximum healthy percentage"
            description="Above 100, new instances launch before old ones end."
            errorText={errors.maxHealthy}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={draft.maxHealthy}
              onChange={({ detail }) => change({ maxHealthy: detail.value })}
            />
          </FormField>
        </ColumnLayout>
        <FormField
          label="Instance warmup - optional"
          description="Leave empty to use the settings of the group."
          errorText={errors.instanceWarmup}
        >
          <SecondsInput
            value={draft.instanceWarmup}
            invalid={Boolean(errors.instanceWarmup)}
            onChange={(instanceWarmup) => change({ instanceWarmup })}
          />
        </FormField>
        <Checkbox
          checked={draft.skipMatching}
          description="Keep the instances that already have the launch template version."
          onChange={({ detail }) => change({ skipMatching: detail.checked })}
        >
          Enable skip matching
        </Checkbox>
        <Checkbox
          checked={draft.isTemplateUpdated}
          description="It also becomes the launch template of the group."
          onChange={({ detail }) =>
            // A rollback goes back to the old template, so it needs a new one
            change({
              isTemplateUpdated: detail.checked,
              autoRollback: detail.checked && draft.autoRollback,
            })
          }
        >
          Update launch template
        </Checkbox>
        {draft.isTemplateUpdated && <MixedInstancesNote group={group} />}
        {draft.isTemplateUpdated && (
          <LaunchTemplateFields
            launchTemplateId={draft.launchTemplateId}
            version={draft.version}
            errorText={errors.launchTemplateId}
            onChange={(launchTemplateId, version) => change({ launchTemplateId, version })}
          />
        )}
        {draft.isTemplateUpdated && (
          <Checkbox
            checked={draft.autoRollback}
            disabled={!canRollBack}
            description={
              canRollBack
                ? 'Return to the old launch template version when the refresh fails.'
                : 'Needs a group that uses a numbered launch template version, not Default or Latest.'
            }
            onChange={({ detail }) => change({ autoRollback: detail.checked })}
          >
            Enable auto rollback
          </Checkbox>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
