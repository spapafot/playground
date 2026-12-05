import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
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
  const [selectedOption, setSelectedOption] = useState(() =>
    findRetentionOption(initialRetentionInDays),
  );

  function save(): void {
    const retentionInDays = optionValueToRetention(selectedOption.value ?? '');
    setRetention.mutate(
      { names: logGroupNames, retentionInDays },
      {
        onSuccess: ({ succeededNames, failures }) => {
          if (succeededNames.length > 0) {
            notify({ type: 'success', content: describeUpdated(succeededNames) });
          }
          for (const failure of failures) {
            reportError(failure.error, `Failed to update the retention of ${failure.name}`);
          }
        },
        onSettled: onDismiss,
      },
    );
  }

  return (
    <Modal
      visible
      header="Retention setting"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={setRetention.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
