import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications } from '../../../shell/notifications';
import { FormModal } from '../shared/FormModal';
import { wholeNumberError } from '../shared/whole-number';

interface NumberFieldDefinition {
  label: string;
  description: string;
  value: number;
  range: { min: number; max?: number };
}

interface MaintenanceModalProps<Settings> {
  title: string;
  isEnabled: boolean;
  numberFields: NumberFieldDefinition[];
  /** A field besides the numbers, whose state the caller holds. */
  children?: ReactNode;
  successMessage: string;
  mutation: UseMutationResult<void, ApiError, Settings>;
  /** Builds the request from the checkbox and the numbers, in the order of numberFields. */
  toSettings: (isEnabled: boolean, numbers: number[]) => Settings;
  onDismiss: () => void;
}

/** Edits one maintenance setting: an "Enabled" checkbox and its numbers. */
export function MaintenanceModal<Settings>({
  title,
  isEnabled,
  numberFields,
  children,
  successMessage,
  mutation,
  toSettings,
  onDismiss,
}: MaintenanceModalProps<Settings>) {
  const { notify } = useNotifications();
  const [isOn, setIsOn] = useState(isEnabled);
  const [texts, setTexts] = useState(() => numberFields.map(({ value }) => String(value)));
  const errors = numberFields.map(({ range }, index) =>
    wholeNumberError(texts[index] ?? '', range),
  );

  // A refused save no longer applies once the settings change
  function changeEnabled(checked: boolean): void {
    mutation.reset();
    setIsOn(checked);
  }

  function changeText(index: number, value: string): void {
    mutation.reset();
    setTexts((current) => current.map((text, position) => (position === index ? value : text)));
  }

  function save(): void {
    if (errors.some(Boolean)) return;
    mutation.mutate(toSettings(isOn, texts.map(Number)), {
      onSuccess: () => {
        notify({ type: 'success', content: successMessage });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      title={title}
      errorHeader="Failed to save changes"
      error={mutation.error}
      isSubmitting={mutation.isPending}
      onSubmit={save}
      onDismiss={onDismiss}
    >
      <Checkbox checked={isOn} onChange={({ detail }) => changeEnabled(detail.checked)}>
        Enabled
      </Checkbox>
      {numberFields.map(({ label, description }, index) => (
        <FormField key={label} label={label} description={description} errorText={errors[index]}>
          <Input
            type="number"
            inputMode="numeric"
            value={texts[index] ?? ''}
            onChange={({ detail }) => changeText(index, detail.value)}
          />
        </FormField>
      ))}
      {children}
    </FormModal>
  );
}
