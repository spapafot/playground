import Checkbox from '@cloudscape-design/components/checkbox';
import { useId } from 'react';

interface GroupCheckboxProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * One of several checkboxes in a form field. By default each would take the ID and the label of
 * the field, which belong to one control.
 */
export function GroupCheckbox({ label, description, checked, onChange }: GroupCheckboxProps) {
  return (
    <Checkbox
      controlId={useId()}
      ariaLabelledby=""
      checked={checked}
      description={description}
      onChange={({ detail }) => onChange(detail.checked)}
    >
      {label}
    </Checkbox>
  );
}
