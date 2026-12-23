import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  hasErrors,
  toGroupSizeChanges,
  toGroupSizeDraft,
  validateGroupSize,
  type GroupSizeDraft,
} from './asg-forms';
import { useDeleteAutoScalingGroup, useUpdateGroupSize } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';

interface GroupModalProps {
  group: AutoScalingGroupSummary;
  onDismiss: () => void;
}

/** ForceDelete: the API terminates the group's instances and removes their root volumes. */
export function DeleteAutoScalingGroupModal({
  group,
  onDismiss,
  onDeleted,
}: GroupModalProps & { onDeleted?: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteGroup = useDeleteAutoScalingGroup();
  const instanceCount = group.instances.length;

  function confirm(): void {
    deleteGroup.mutate(group.name, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully deleted Auto Scaling group ${group.name}.`,
        });
        onDismiss();
        onDeleted?.();
      },
      onError: (error) => {
        reportError(error, `Failed to delete Auto Scaling group ${group.name}`);
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete Auto Scaling group"
      confirmationText="delete"
      fieldLabel="To confirm deletion, type delete in the field."
      confirmLabel="Delete"
      loading={deleteGroup.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="xs">
        <Box variant="p">
          Are you sure you want to delete the Auto Scaling group{' '}
          <Box variant="strong">{group.name}</Box>?
        </Box>
        {instanceCount > 0 && (
          <Box variant="p">
            {instanceCount === 1
              ? 'Deleting the group terminates its 1 instance.'
              : `Deleting the group terminates its ${instanceCount} instances.`}
          </Box>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}

export function EditGroupSizeModal({ group, onDismiss }: GroupModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateGroupSize = useUpdateGroupSize(group.name);
  const [loaded] = useState(() => toGroupSizeDraft(group));
  const [draft, setDraft] = useState<GroupSizeDraft>(loaded);
  const [showErrors, setShowErrors] = useState(false);
  const errors = showErrors ? validateGroupSize(draft) : {};

  function change(changes: Partial<GroupSizeDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(): void {
    setShowErrors(true);
    if (hasErrors(validateGroupSize(draft))) return;
    updateGroupSize.mutate(toGroupSizeChanges(draft, loaded), {
      onSuccess: () => {
        notify({
          // A second edit replaces the flash of the first instead of stacking it
          id: `asg-updated-${group.name}`,
          type: 'success',
          content: `Successfully updated Auto Scaling group ${group.name}.`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, `Failed to update Auto Scaling group ${group.name}`),
    });
  }

  return (
    <Modal
      visible
      header="Edit group size"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateGroupSize.isPending} onClick={submit}>
              Update
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Desired capacity" errorText={errors.desiredCapacity}>
          <Input
            type="number"
            inputMode="numeric"
            value={draft.desiredCapacity}
            invalid={Boolean(errors.desiredCapacity)}
            onChange={({ detail }) => change({ desiredCapacity: detail.value })}
          />
        </FormField>
        <FormField
          label="Min desired capacity"
          constraintText="Equal or less than desired capacity"
          errorText={errors.minSize}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={draft.minSize}
            invalid={Boolean(errors.minSize)}
            onChange={({ detail }) => change({ minSize: detail.value })}
          />
        </FormField>
        <FormField
          label="Max desired capacity"
          constraintText="Equal or greater than desired capacity"
          errorText={errors.maxSize}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={draft.maxSize}
            invalid={Boolean(errors.maxSize)}
            onChange={({ detail }) => change({ maxSize: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
