import Box from '@cloudscape-design/components/box';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import {
  describeFailure,
  type FailureMessage,
  useNotifications,
  useReportError,
} from '../../../../shell/notifications';
import { optionValueToRetention, RETENTION_OPTIONS, retentionToOptionValue } from '../logs-format';
import { useSetRetention } from '../logs-queries';

export const RETENTION_SELECT_OPTIONS: SelectProps.Option[] = RETENTION_OPTIONS.map((option) => ({
  value: retentionToOptionValue(option.days),
  label: option.label,
}));

export function findRetentionOption(days: number | null): SelectProps.Option {
  const value = retentionToOptionValue(days);
  return (
    RETENTION_SELECT_OPTIONS.find((option) => option.value === value) ?? {
      value,
      label: `${days} days`,
    }
  );
}

interface EditRetentionModalProps {
  logGroupNames: string[];
  /** The current setting, shown first; null is "Never expire". */
  initialRetentionInDays: number | null;
  onDismiss: () => void;
}

function describeUpdated(names: string[]): string {
  if (names.length === 1) {
    return `Retention setting for log group ${names[0]} updated successfully.`;
  }
  return `Retention setting for ${names.length} log groups updated successfully.`;
}

/** The console's "Retention setting" dialog. Mount it only while it is open. */
export function EditRetentionModal({
  logGroupNames,
  initialRetentionInDays,
  onDismiss,
}: EditRetentionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setRetention = useSetRetention();
  const labelId = useId();
  const isSingleGroup = logGroupNames.length === 1;
  const [failure, setFailure] = useState<FailureMessage>();
  const [openedRetentionInDays] = useState(initialRetentionInDays);
  const [selectedOption, setSelectedOption] = useState(() =>
    findRetentionOption(initialRetentionInDays),
  );

  function save(): void {
    const retentionInDays = optionValueToRetention(selectedOption.value ?? '');
    // Several groups can have other settings than the one shown
    if (isSingleGroup && retentionInDays === openedRetentionInDays) {
      onDismiss();
      return;
    }
    setFailure(undefined);
    setRetention.mutate(
      { names: logGroupNames, retentionInDays },
      {
        onSuccess: ({ succeededNames, failures }) => {
          const headerOf = (name: string) => `Failed to update the retention of ${name}`;
          const [firstFailure] = failures;
          if (firstFailure && isSingleGroup) {
            setFailure(describeFailure(firstFailure.error, headerOf(firstFailure.name)));
            return;
          }
          if (succeededNames.length > 0) {
            notify({ type: 'success', content: describeUpdated(succeededNames) });
          }
          for (const { name, error } of failures) reportError(error, headerOf(name));
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Retention setting"
      saveLabel="Save"
      saving={setRetention.isPending}
      error={failure}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="xs">
        <Box variant="p" id={labelId}>
          Expire events after:
        </Box>
        <Select
          selectedOption={selectedOption}
          options={RETENTION_SELECT_OPTIONS}
          ariaLabelledby={labelId}
          onChange={({ detail }) => setSelectedOption(detail.selectedOption)}
        />
      </SpaceBetween>
    </FormModal>
  );
}
