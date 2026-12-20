import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { useUpdateRole } from '../iam-queries';
import type { RoleDetail } from '../iam-types';
import {
  CUSTOM_DURATION,
  MAX_ROLE_DESCRIPTION_LENGTH,
  SESSION_DURATION_OPTIONS,
  initialRoleSummaryValues,
  sessionSeconds,
  validateRoleSummary,
  type RoleSummaryValues,
} from './role-summary-model';

interface EditRoleSummaryModalProps {
  role: RoleDetail;
  onDismiss: () => void;
}

/** The Summary "Edit" of a role: description and maximum session duration (built without a capture). */
export function EditRoleSummaryModal({ role, onDismiss }: EditRoleSummaryModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateRole = useUpdateRole(role.roleName);
  const [values, setValues] = useState<RoleSummaryValues>(() =>
    initialRoleSummaryValues(role.description, role.maxSessionDuration),
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = isSubmitted ? validateRoleSummary(values) : {};
  const selectedDuration =
    SESSION_DURATION_OPTIONS.find((option) => option.value === values.durationChoice) ?? null;

  function save(): void {
    setIsSubmitted(true);
    if (Object.keys(validateRoleSummary(values)).length > 0) return;
    updateRole.mutate(
      { description: values.description, maxSessionDuration: sessionSeconds(values) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Role ${role.roleName} updated.` });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update the role'),
      },
    );
  }

  return (
    <ConfirmModal
      title="Edit role summary"
      confirmLabel="Save changes"
      loading={updateRole.isPending}
      onConfirm={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Description"
          description="Add a short explanation for this role."
          constraintText={`Maximum ${MAX_ROLE_DESCRIPTION_LENGTH} characters.`}
          errorText={errors.description}
        >
          <Textarea
            value={values.description}
            ariaLabel="Description"
            onChange={({ detail }) => setValues({ ...values, description: detail.value })}
          />
        </FormField>
        <FormField
          label="Maximum session duration"
          description="How long a session that assumes this role can last."
        >
          <Select
            selectedOption={selectedDuration}
            options={SESSION_DURATION_OPTIONS}
            ariaLabel="Maximum session duration"
            onChange={({ detail }) =>
              setValues({ ...values, durationChoice: detail.selectedOption.value ?? '' })
            }
          />
        </FormField>
        {values.durationChoice === CUSTOM_DURATION && (
          <FormField
            label="Duration in seconds"
            constraintText="From 3600 to 43200 seconds (1 to 12 hours)."
            errorText={errors.customSeconds}
          >
            <Input
              type="number"
              value={values.customSeconds}
              ariaLabel="Duration in seconds"
              onChange={({ detail }) => setValues({ ...values, customSeconds: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ConfirmModal>
  );
}
