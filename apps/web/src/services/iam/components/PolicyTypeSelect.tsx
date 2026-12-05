import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import { ATTACHED_POLICY_TYPE_OPTIONS, POLICY_TYPE_OPTIONS } from '../iam-format';

interface PolicyTypeSelectProps {
  value: string;
  onChange: (value: string) => void;
  /** Permissions tabs list inline policies too, so they offer "Customer inline". */
  includesInline?: boolean;
}

/** The console's "Filter by Type" select next to a policy table's search box. */
export function PolicyTypeSelect({
  value,
  onChange,
  includesInline = false,
}: PolicyTypeSelectProps) {
  const options = includesInline ? ATTACHED_POLICY_TYPE_OPTIONS : POLICY_TYPE_OPTIONS;
  const selectedOption = options.find((option) => option.value === value) ?? options[0] ?? null;

  return (
    <FormField label="Filter by Type">
      <Select
        selectedOption={selectedOption}
        options={options}
        ariaLabel="Filter by Type"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
