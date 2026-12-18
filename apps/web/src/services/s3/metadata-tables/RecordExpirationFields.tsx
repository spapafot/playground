import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  DAYS_CONSTRAINT,
  getRecordExpirationError,
  type RecordExpirationDraft,
} from './record-expiration-draft';

const ENABLED_VALUE = 'enabled';
const DISABLED_VALUE = 'disabled';

interface RecordExpirationFieldsProps {
  value: RecordExpirationDraft;
  onChange: (value: RecordExpirationDraft) => void;
  showErrors: boolean;
}

export function RecordExpirationFields({
  value,
  onChange,
  showErrors,
}: RecordExpirationFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Record expiration"
        description="Expire journal table records to minimize storage costs."
      >
        <RadioGroup
          value={value.isEnabled ? ENABLED_VALUE : DISABLED_VALUE}
          items={[
            { value: DISABLED_VALUE, label: 'Disabled' },
            { value: ENABLED_VALUE, label: 'Enabled' },
          ]}
          onChange={({ detail }) =>
            onChange({ ...value, isEnabled: detail.value === ENABLED_VALUE })
          }
        />
      </FormField>
      {value.isEnabled && (
        <FormField
          label="Days after which records expire"
          constraintText={DAYS_CONSTRAINT}
          errorText={showErrors ? getRecordExpirationError(value) : undefined}
        >
          <Input
            value={value.days}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ ...value, days: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
