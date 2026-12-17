import Box from '@cloudscape-design/components/box';
import Icon from '@cloudscape-design/components/icon';
import Toggle from '@cloudscape-design/components/toggle';

import './lambda-components.css';

interface ToggleCardProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Set when the setting cannot be used with the rest of the form. */
  disabledReason?: string;
  /** Marks a setting that cannot change after the function is created. */
  isFixedAtCreation?: boolean;
}

/** A setting card of the Create function page: bold label, description, toggle on the right. */
export function ToggleCard({
  label,
  description,
  checked,
  onChange,
  disabledReason,
  isFixedAtCreation = false,
}: ToggleCardProps) {
  return (
    <div className="lambda-toggle-card">
      <div>
        <Box variant="strong">
          {isFixedAtCreation && (
            <>
              <Icon name="lock-private" ariaLabel="Cannot add or remove after creation" />{' '}
            </>
          )}
          {label}
        </Box>
        <Box variant="small" color="text-body-secondary" display="block">
          {description}
        </Box>
        {disabledReason && (
          <Box variant="small" color="text-status-inactive" display="block">
            {disabledReason}
          </Box>
        )}
      </div>
      <Toggle
        checked={checked}
        disabled={disabledReason !== undefined}
        ariaLabel={label}
        onChange={({ detail }) => onChange(detail.checked)}
      />
    </div>
  );
}
