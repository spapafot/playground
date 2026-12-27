import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';

interface ApplyImmediatelyFieldProps {
  value: boolean;
  onChange: (value: boolean) => void;
  /** Set when the change opens a port, which RDS never leaves to the maintenance window. */
  opensPort?: boolean;
}

/** "Apply immediately" of the option forms (built without a capture). */
export function ApplyImmediatelyField({
  value,
  onChange,
  opensPort = false,
}: ApplyImmediatelyFieldProps) {
  return (
    <FormField
      label="Apply immediately"
      description="Apply the change now, or during the next maintenance window of the DB instances that use the group."
      constraintText={opensPort ? 'A change that opens a port is always applied now.' : undefined}
    >
      <RadioGroup
        value={value || opensPort ? 'yes' : 'no'}
        onChange={({ detail }) => onChange(detail.value === 'yes')}
        items={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No', disabled: opensPort },
        ]}
      />
    </FormField>
  );
}
