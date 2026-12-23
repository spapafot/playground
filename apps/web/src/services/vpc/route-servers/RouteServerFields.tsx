import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  ASN_ERROR,
  DEFAULT_PERSIST_MINUTES,
  formatMinutes,
  parseAsn,
  PERSIST_MINUTES,
} from './route-server-form';

const ENABLE = 'enable';
const DISABLE = 'disable';

const DURATION_OPTIONS = PERSIST_MINUTES.map((minutes) => ({
  value: String(minutes),
  label: formatMinutes(minutes),
}));

interface AsnFieldProps {
  label: string;
  value: string;
  placeholder: string;
  showErrors: boolean;
  onChange: (value: string) => void;
}

export function AsnField({ label, value, placeholder, showErrors, onChange }: AsnFieldProps) {
  return (
    <FormField
      label={label}
      description="Use a private ASN, from 64512 to 65534 or from 4200000000 to 4294967294."
      constraintText="From 1 to 4294967295."
      errorText={showErrors && parseAsn(value) === null ? ASN_ERROR : undefined}
    >
      <Input
        value={value}
        placeholder={placeholder}
        inputMode="numeric"
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

interface PersistRoutesFieldsProps {
  /** Minutes, or null while routes are not persisted. */
  duration: number | null;
  onChange: (duration: number | null) => void;
}

export function PersistRoutesFields({ duration, onChange }: PersistRoutesFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Persist routes"
        description="Whether the route server keeps its routes after all BGP sessions end."
      >
        <RadioGroup
          value={duration === null ? DISABLE : ENABLE}
          items={[
            { value: ENABLE, label: 'Enable' },
            { value: DISABLE, label: 'Disable' },
          ]}
          onChange={({ detail }) =>
            onChange(detail.value === ENABLE ? DEFAULT_PERSIST_MINUTES : null)
          }
        />
      </FormField>
      {duration !== null && (
        <FormField
          label="Persist duration"
          description="How long the route server waits after BGP is up again before it drops the kept routes."
        >
          <Select
            options={DURATION_OPTIONS}
            selectedOption={
              DURATION_OPTIONS.find((option) => option.value === String(duration)) ?? null
            }
            onChange={({ detail }) => onChange(Number(detail.selectedOption.value))}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
