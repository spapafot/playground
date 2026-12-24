import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { DateTimeField } from '../../../components/DateTimeField';
import { FormModal } from '../../../components/FormModal';
import { listTimeZones } from '../../eventbridge/scheduler/time-zones';
import { hasErrors } from './asg-forms';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import type { ScheduledActionSummary } from './auto-scaling-groups-types';
import {
  createScheduledActionDraft,
  CRON,
  ONCE,
  RECURRENCE_OPTIONS,
  toScheduledActionChanges,
  toScheduledActionDraft,
  toScheduledActionInput,
  validateScheduledAction,
  type ScheduledActionDraft,
  type ScheduledActionErrors,
} from './scheduled-action-form';
import { useGroupDialogChange } from './use-group-change';

/** Keeps the three sizes side by side in the dialog. */
const SIZE_FIELD_MIN_WIDTH = 120;

const SIZE_FIELDS = [
  { id: 'desiredCapacity', label: 'Desired capacity' },
  { id: 'minSize', label: 'Min' },
  { id: 'maxSize', label: 'Max' },
] as const;

interface FieldsProps {
  draft: ScheduledActionDraft;
  errors: ScheduledActionErrors;
  onChange: (changes: Partial<ScheduledActionDraft>) => void;
}

function ScheduleFields({ draft, errors, onChange }: FieldsProps) {
  const isOnce = draft.recurrence === ONCE;
  const timeZones = useMemo(
    () => [...new Set([draft.timeZone, ...listTimeZones()])].map((value) => ({ value })),
    [draft.timeZone],
  );
  const zoneText = `Time zone: ${draft.timeZone}. Use the 24-hour format.`;
  return (
    <SpaceBetween size="l">
      <FormField label="Recurrence">
        <Select
          options={RECURRENCE_OPTIONS}
          selectedOption={
            RECURRENCE_OPTIONS.find((option) => option.value === draft.recurrence) ?? null
          }
          onChange={({ detail }) =>
            onChange({ recurrence: detail.selectedOption.value ?? draft.recurrence })
          }
        />
      </FormField>
      {draft.recurrence === CRON && (
        <FormField
          label="Cron expression"
          description="Minute, hour, day of month, month and day of week."
          errorText={errors.cronExpression}
        >
          <Input
            placeholder="0 9 * * 1-5"
            value={draft.cronExpression}
            onChange={({ detail }) => onChange({ cronExpression: detail.value })}
          />
        </FormField>
      )}
      <FormField label="Time zone">
        <Select
          filteringType="auto"
          options={timeZones}
          selectedOption={{ value: draft.timeZone, label: draft.timeZone }}
          onChange={({ detail }) =>
            onChange({ timeZone: detail.selectedOption.value ?? draft.timeZone })
          }
        />
      </FormField>
      <DateTimeField
        label={isOnce ? 'Start time' : 'Start time - optional'}
        value={draft.startAt}
        constraintText={zoneText}
        errorText={errors.startAt}
        onChange={(startAt) => onChange({ startAt })}
      />
      {!isOnce && (
        <DateTimeField
          label="End time - optional"
          value={draft.endAt}
          constraintText={zoneText}
          errorText={errors.endAt}
          onChange={(endAt) => onChange({ endAt })}
        />
      )}
    </SpaceBetween>
  );
}

interface ScheduledActionModalProps {
  groupName: string;
  /** Left out for a new action. */
  action?: ScheduledActionSummary;
  takenNames: readonly string[];
  onDismiss: () => void;
}

export function ScheduledActionModal({
  groupName,
  action,
  takenNames,
  onDismiss,
}: ScheduledActionModalProps) {
  const isEdit = action !== undefined;
  const [loaded] = useState(() =>
    action ? toScheduledActionDraft(action) : createScheduledActionDraft(),
  );
  const [draft, setDraft] = useState(loaded);
  // Checked at the click: a start time can pass while the dialog is open
  const [errors, setErrors] = useState<ScheduledActionErrors>({});
  const name = draft.name.trim();
  const {
    save,
    isSaving,
    error: saveError,
  } = useGroupDialogChange({
    change: (next: ScheduledActionDraft) =>
      isEdit
        ? autoScalingGroupsApi.updateScheduledAction(
            groupName,
            loaded.name,
            toScheduledActionChanges(next, loaded),
          )
        : autoScalingGroupsApi.createScheduledAction(groupName, toScheduledActionInput(next)),
    success: `Successfully ${isEdit ? 'updated' : 'created'} scheduled action ${name}.`,
    failure: `Failed to ${isEdit ? 'update' : 'create'} scheduled action ${name}`,
    onDone: onDismiss,
  });

  function change(changes: Partial<ScheduledActionDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(): void {
    const found = validateScheduledAction(
      draft,
      takenNames,
      Date.now(),
      isEdit ? loaded : undefined,
    );
    setErrors(found);
    if (!hasErrors(found)) save(draft);
  }

  return (
    <FormModal
      header={isEdit ? 'Edit scheduled action' : 'Create scheduled action'}
      saveLabel={isEdit ? 'Update' : 'Create'}
      saving={isSaving}
      error={saveError}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Name" errorText={errors.name}>
          <Input
            value={draft.name}
            disabled={isEdit}
            onChange={({ detail }) => change({ name: detail.value })}
          />
        </FormField>
        <FormField description="Provide at least one value. The group keeps the values you leave empty.">
          <ColumnLayout columns={SIZE_FIELDS.length} minColumnWidth={SIZE_FIELD_MIN_WIDTH}>
            {SIZE_FIELDS.map((field) => (
              <FormField key={field.id} label={field.label} errorText={errors[field.id]}>
                <Input
                  type="number"
                  inputMode="numeric"
                  value={draft[field.id]}
                  onChange={({ detail }) => change({ [field.id]: detail.value })}
                />
              </FormField>
            ))}
          </ColumnLayout>
        </FormField>
        <ScheduleFields draft={draft} errors={errors} onChange={change} />
      </SpaceBetween>
    </FormModal>
  );
}
