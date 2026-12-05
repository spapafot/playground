import Box from '@cloudscape-design/components/box';
import Toggle from '@cloudscape-design/components/toggle';

import './lambda-components.css';

interface ToggleCardProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A setting card of the Create function page: bold label, description, toggle on the right. */
export function ToggleCard({ label, description, checked, onChange }: ToggleCardProps) {
  return (
    <div className="lambda-toggle-card">
      <div>
        <Box variant="strong">{label}</Box>
        <Box variant="small" color="text-body-secondary" display="block">
          {description}
        </Box>
      </div>
      <Toggle
        checked={checked}
        ariaLabel={label}
        onChange={({ detail }) => onChange(detail.checked)}
      />
    </div>
  );
}
