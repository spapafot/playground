import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

const MFA_CODE_PATTERN = /^\d{6}$/;

export interface MfaCodeValues {
  code1: string;
  code2: string;
}

export interface MfaCodeErrors {
  code1?: string;
  code2?: string;
}

export function validateMfaCodes(values: MfaCodeValues): MfaCodeErrors {
  const errors: MfaCodeErrors = {};
  if (!MFA_CODE_PATTERN.test(values.code1.trim())) errors.code1 = 'Enter a 6-digit code.';
  if (!MFA_CODE_PATTERN.test(values.code2.trim())) errors.code2 = 'Enter a 6-digit code.';
  else if (values.code2.trim() === values.code1.trim()) {
    errors.code2 = 'Enter the next code the app shows, not the same one.';
  }
  return errors;
}

interface MfaCodeFieldsProps {
  values: MfaCodeValues;
  errors: MfaCodeErrors;
  onChange: (changes: Partial<MfaCodeValues>) => void;
}

/** Two consecutive codes from the authenticator app, as Assign MFA device and Resync ask. */
export function MfaCodeFields({ values, errors, onChange }: MfaCodeFieldsProps) {
  return (
    <SpaceBetween size="m">
      <FormField label="MFA code 1" errorText={errors.code1}>
        <Input
          value={values.code1}
          inputMode="numeric"
          ariaLabel="MFA code 1"
          onChange={({ detail }) => onChange({ code1: detail.value })}
        />
      </FormField>
      <FormField label="MFA code 2" errorText={errors.code2}>
        <Input
          value={values.code2}
          inputMode="numeric"
          ariaLabel="MFA code 2"
          onChange={({ detail }) => onChange({ code2: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
