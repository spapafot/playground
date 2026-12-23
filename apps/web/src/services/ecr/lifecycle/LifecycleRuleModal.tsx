import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { ChangedElsewhereAlert } from '../ChangedElsewhereAlert';
import { useLoadedState } from '../use-loaded-state';
import {
  COUNT_TYPE_LABELS,
  IMAGE_STATUS_LABELS,
  lifecycleRulesOf,
  newLifecycleRuleValues,
  toLifecyclePolicyText,
  toLifecycleRule,
  toLifecycleRuleValues,
  validateLifecycleRule,
  type ImageStatusId,
  type LifecycleCountType,
  type LifecycleRule,
  type LifecycleRuleValues,
} from './lifecycle-model';
import { lifecyclePolicyKey, useSaveLifecyclePolicy } from './lifecycle-queries';

interface LifecycleRuleModalProps {
  repositoryName: string;
  /** The policy the rule is in, or null for none. */
  policy: string | null;
  /** The rule to change, or null for a new one. */
  rule: LifecycleRule | null;
  onDismiss: () => void;
}

function toOptions<Id extends string>(labels: Record<Id, string>): { value: Id; label: string }[] {
  return (Object.entries(labels) as [Id, string][]).map(([value, label]) => ({ value, label }));
}

const IMAGE_STATUS_OPTIONS = toOptions<ImageStatusId>(IMAGE_STATUS_LABELS);
const COUNT_TYPE_OPTIONS = toOptions<LifecycleCountType>(COUNT_TYPE_LABELS);

/** What a save does to the rule once the policy changed elsewhere. */
function nextSaveText(opened: LifecycleRule | null, current: LifecycleRule | undefined): string {
  if (!opened) return 'Save again to add your rule to the new policy.';
  const name = `Rule ${opened.rulePriority}`;
  if (!current) return `${name} is no longer there, so saving creates it again.`;
  return JSON.stringify(current) === JSON.stringify(opened)
    ? 'Save again to add your change to the new policy.'
    : `${name} changed too, and saving replaces it.`;
}

/** Creates or edits one rule; ECR stores the policy as a whole. Mount it only while it is open. */
export function LifecycleRuleModal({
  repositoryName,
  policy: openedPolicy,
  rule: openedRule,
  onDismiss,
}: LifecycleRuleModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const savePolicy = useSaveLifecyclePolicy(repositoryName);
  const {
    state: policy,
    hasChanged,
    reloadAfter,
  } = useLoadedState(lifecyclePolicyKey(repositoryName), openedPolicy);
  const rules = lifecycleRulesOf(policy);
  const isRule = (other: LifecycleRule) => other.rulePriority === openedRule?.rulePriority;
  // None for a new rule, and for one that is gone from the policy that a change elsewhere brought
  const rule = rules.find(isRule);
  const otherRules = rules.filter((other) => !isRule(other));
  const [values, setValues] = useState<LifecycleRuleValues>(() =>
    openedRule ? toLifecycleRuleValues(openedRule) : newLifecycleRuleValues(rules),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const validation = validateLifecycleRule(values, otherRules);
  const errors = hasSubmitted ? validation : {};
  const isPrefix = values.imageStatus === 'prefix';
  const isByAge = values.countType === 'sinceImagePushed';

  function update(changes: Partial<LifecycleRuleValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function save(): void {
    setHasSubmitted(true);
    if (Object.values(validation).some(Boolean)) return;
    const newPolicy = toLifecyclePolicyText([...otherRules, toLifecycleRule(values)]);
    const input = { policy: newPolicy, loaded: policy };
    savePolicy.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Lifecycle rule ${values.priority} was ${rule ? 'updated' : 'created'}.`,
        });
        onDismiss();
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save lifecycle rule');
      },
    });
  }

  return (
    <Modal
      visible
      header={rule ? 'Edit lifecycle rule' : 'Create lifecycle rule'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={savePolicy.isPending} onClick={save}>
              {rule ? 'Save changes' : 'Create rule'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        {hasChanged && (
          <ChangedElsewhereAlert setting="The lifecycle policy">
            {nextSaveText(openedRule, rule)}
          </ChangedElsewhereAlert>
        )}
        <FormField
          label="Rule priority"
          description="Rules run from the lowest number to the highest. Each number is used once."
          errorText={errors.priority}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={values.priority}
            onChange={({ detail }) => update({ priority: detail.value })}
          />
        </FormField>
        <FormField label="Rule description - optional">
          <Input
            value={values.description}
            onChange={({ detail }) => update({ description: detail.value })}
          />
        </FormField>
        <FormField label="Image status" description="Which images the rule selects.">
          <Select
            options={IMAGE_STATUS_OPTIONS}
            selectedOption={
              IMAGE_STATUS_OPTIONS.find(({ value }) => value === values.imageStatus) ?? null
            }
            onChange={({ detail }) =>
              update({ imageStatus: detail.selectedOption.value as ImageStatusId })
            }
          />
        </FormField>
        {(isPrefix || values.imageStatus === 'pattern') && (
          <FormField
            label={isPrefix ? 'Tag prefixes' : 'Tag patterns'}
            description={
              isPrefix
                ? 'An image is selected when its tags match all the prefixes. Separate them with commas.'
                : 'An image is selected when its tags match all the patterns. Use * for any characters, and separate patterns with commas.'
            }
            errorText={errors.tags}
          >
            <Input
              value={values.tags}
              placeholder={isPrefix ? 'dev, test' : 'dev-*, *-test'}
              onChange={({ detail }) => update({ tags: detail.value })}
            />
          </FormField>
        )}
        <FormField label="Match criteria">
          <Select
            options={COUNT_TYPE_OPTIONS}
            selectedOption={
              COUNT_TYPE_OPTIONS.find(({ value }) => value === values.countType) ?? null
            }
            onChange={({ detail }) =>
              update({ countType: detail.selectedOption.value as LifecycleCountType })
            }
          />
        </FormField>
        <FormField
          label={isByAge ? 'Days' : 'Image count'}
          description={
            isByAge
              ? 'Selected images that are older are expired.'
              : 'The newest images up to this count are kept, and the others are expired.'
          }
          errorText={errors.count}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={values.count}
            onChange={({ detail }) => update({ count: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
