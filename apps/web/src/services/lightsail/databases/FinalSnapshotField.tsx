import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { FinalSnapshotChoice } from './database-actions';

interface FinalSnapshotFieldProps {
  value: FinalSnapshotChoice;
  onChange: (value: FinalSnapshotChoice) => void;
  /** Shown once the user has tried to delete. */
  errorText?: string | null;
}

/** "Create a final snapshot" with its name, inside both delete confirmations (convention). */
export function FinalSnapshotField({ value, onChange, errorText }: FinalSnapshotFieldProps) {
  return (
    <SpaceBetween size="s">
      <Checkbox
        checked={value.isEnabled}
        onChange={({ detail }) => onChange({ ...value, isEnabled: detail.checked })}
        description="Keep a copy of the data that you can create a new database from."
      >
        Create a final snapshot
      </Checkbox>
      {value.isEnabled && (
        <FormField label="Final snapshot name" errorText={errorText}>
          <Input
            value={value.snapshotName}
            onChange={({ detail }) => onChange({ ...value, snapshotName: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
