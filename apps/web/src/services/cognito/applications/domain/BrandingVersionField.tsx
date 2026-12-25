import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';

import type { ManagedLoginVersion } from '../applications-types';
import { BRANDING_VERSION_OPTIONS } from './domain-options';

/** The sign-up and sign-in pages of a prefix or custom domain. */
export function BrandingVersionField({
  value,
  onChange,
}: {
  value: ManagedLoginVersion;
  onChange: (version: ManagedLoginVersion) => void;
}) {
  return (
    <FormField
      label="Branding version"
      description="Choose the sign-up and sign-in pages that this domain serves."
    >
      <RadioGroup
        ariaLabel="Branding version"
        value={String(value)}
        items={BRANDING_VERSION_OPTIONS.map((option) => ({
          value: String(option.value),
          label: option.label,
          description: option.description,
        }))}
        onChange={({ detail }) => onChange(Number(detail.value) as ManagedLoginVersion)}
      />
    </FormField>
  );
}
