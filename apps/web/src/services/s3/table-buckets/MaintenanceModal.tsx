import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { isSameContent } from '../shared/is-same-content';
import { useLoadedValue, type WithLoaded } from '../shared/use-loaded-value';
import { wholeNumberError } from '../shared/whole-number';

interface NumberFieldDefinition {
  label: string;
  description: string;
  value: number;
  range: { min: number; max?: number };
}

interface MaintenanceModalProps<Settings extends object, Stored> {
  title: string;
  /** Starts the warning about a change made elsewhere, for example "Compaction". */
  settingName: string;
  /** The setting as the page shows it. */
  stored: Stored;
  isEnabled: boolean;
  numberFields: NumberFieldDefinition[];
  /** A field besides the numbers, whose state the caller holds. */
  children?: ReactNode;
  successMessage: string;
  mutation: UseMutationResult<void, ApiError, WithLoaded<Settings, Stored>>;
  /** Builds the request from the checkbox and the numbers, in the order of numberFields. */
  toSettings: (isEnabled: boolean, numbers: number[]) => Settings;
  onDismiss: () => void;
}

/** Edits one maintenance setting: an "Enabled" checkbox and its numbers. */
export function MaintenanceModal<Settings extends object, Stored>({
  title,
  settingName,
  stored,
  isEnabled,
  numberFields,
  children,
  successMessage,
  mutation,
  toSettings,
  onDismiss,
}: MaintenanceModalProps<Settings, Stored>) {
  const { notify } = useNotifications();
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(stored);
  const [isOn, setIsOn] = useState(isEnabled);
  const [texts, setTexts] = useState(() => numberFields.map(({ value }) => String(value)));
  const [opened] = useState(() =>
    toSettings(
      isEnabled,
      numberFields.map(({ value }) => value),
    ),
  );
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
    const settings = toSettings(isOn, texts.map(Number));
    if (!hasChanged && isSameContent(settings, opened)) {
      onDismiss();
      return;
    }
    mutation.mutate(
      { ...settings, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successMessage });
          onDismiss();
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <FormModal
      size="large"
      header={title}
      error={saveFailure(mutation.error, 'Failed to save changes')}
      saving={mutation.isPending}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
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
        {hasChanged && <ChangedSettingAlert setting={settingName} />}
      </SpaceBetween>
    </FormModal>
  );
}
