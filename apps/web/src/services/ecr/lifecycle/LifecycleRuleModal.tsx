import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  COUNT_TYPE_LABELS,
  IMAGE_STATUS_LABELS,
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
import { useSaveLifecyclePolicy } from './lifecycle-queries';

interface LifecycleRuleModalProps {
  repositoryName: string;
  rules: readonly LifecycleRule[];
  /** The rule to change, or null for a new one. */
  rule: LifecycleRule | null;
  onDismiss: () => void;
}

function toOptions<Id extends string>(labels: Record<Id, string>): { value: Id; label: string }[] {
  return (Object.entries(labels) as [Id, string][]).map(([value, label]) => ({ value, label }));
}

const IMAGE_STATUS_OPTIONS = toOptions<ImageStatusId>(IMAGE_STATUS_LABELS);
const COUNT_TYPE_OPTIONS = toOptions<LifecycleCountType>(COUNT_TYPE_LABELS);

/** Creates or edits one rule; ECR stores the policy as a whole. Mount it only while it is open. */
export function LifecycleRuleModal({
  repositoryName,
  rules,
  rule,
  onDismiss,
}: LifecycleRuleModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const savePolicy = useSaveLifecyclePolicy(repositoryName);
  const otherRules = rules.filter((other) => other.rulePriority !== rule?.rulePriority);
  const [values, setValues] = useState<LifecycleRuleValues>(() =>
    rule ? toLifecycleRuleValues(rule) : newLifecycleRuleValues(rules),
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
    savePolicy.mutate(toLifecyclePolicyText([...otherRules, toLifecycleRule(values)]), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Lifecycle rule ${values.priority} was ${rule ? 'updated' : 'created'}.`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to save lifecycle rule'),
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
