import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { InfoLink } from '../../../components/InfoLink';
import { formatDataDeletionPolicy } from './knowledge-bases-format';
import type { DataDeletionPolicy } from './knowledge-bases-types';

const LABEL = 'Data deletion policy';
const OPTIONS = (['DELETE', 'RETAIN'] as const).map((value) => ({
  value,
  label: formatDataDeletionPolicy(value),
}));

interface DataDeletionPolicyFieldProps {
  /** Null for a data source that was made without one. */
  value: DataDeletionPolicy | null;
  onChange: (policy: DataDeletionPolicy) => void;
}

export function DataDeletionPolicyField({ value, onChange }: DataDeletionPolicyFieldProps) {
  return (
    <FormField
      label={LABEL}
      info={<InfoLink topic={LABEL} />}
      description="By default, the vector store data will be deleted when the data source is deleted. Otherwise, you can choose to retain vector store data."
    >
      <Select
        selectedOption={OPTIONS.find((option) => option.value === value) ?? null}
        options={OPTIONS}
        placeholder="Not set"
        onChange={({ detail }) => onChange(detail.selectedOption.value as DataDeletionPolicy)}
      />
    </FormField>
  );
}
