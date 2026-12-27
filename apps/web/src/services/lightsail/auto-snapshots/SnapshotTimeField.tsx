import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

const HOURS_PER_DAY = 24;
export const DEFAULT_SNAPSHOT_TIME = '06:00';

/** The times that Lightsail accepts: whole hours in UTC, "00:00" to "23:00". */
const TIME_OPTIONS = Array.from({ length: HOURS_PER_DAY }, (_, hour) => {
  const value = `${String(hour).padStart(2, '0')}:00`;
  return { value, label: `${value} UTC` };
});

interface SnapshotTimeFieldProps {
  value: string;
  onChange: (snapshotTimeOfDay: string) => void;
  disabled?: boolean;
}

/** The hour of the daily automatic snapshot. */
export function SnapshotTimeField({ value, onChange, disabled }: SnapshotTimeFieldProps) {
  return (
    <FormField
      label="Snapshot time"
      description="The hour of the day, in UTC, when the daily snapshot starts."
    >
      <Select
        selectedOption={TIME_OPTIONS.find((option) => option.value === value) ?? null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? DEFAULT_SNAPSHOT_TIME)}
        options={TIME_OPTIONS}
        disabled={disabled}
        ariaLabel="Snapshot time"
      />
    </FormField>
  );
}
