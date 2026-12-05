import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import type { ReactNode } from 'react';

interface OptionCheckboxProps {
  label: string;
  description: string;
  checked: boolean;
  /** False when a requirement is missing; a checked option can still be turned off. */
  isAvailable?: boolean;
  /** For options that the form cannot change, such as password sign-in. */
  isLocked?: boolean;
  /** Shown under the option, for example the requirement it lacks. */
  hint?: ReactNode;
  onChange: (checked: boolean) => void;
}

/** A checkbox of a settings form, with a requirement or note under it. */
export function OptionCheckbox({
  label,
  description,
  checked,
  isAvailable = true,
  isLocked = false,
  hint,
  onChange,
}: OptionCheckboxProps) {
  return (
    <div>
      <Checkbox
        checked={checked}
        disabled={isLocked || (!isAvailable && !checked)}
        description={description}
        onChange={({ detail }) => onChange(detail.checked)}
      >
        {label}
      </Checkbox>
      {hint !== undefined && (
        <Box variant="small" color="text-body-secondary" padding={{ left: 'xl' }}>
          {hint}
        </Box>
      )}
    </div>
  );
}
