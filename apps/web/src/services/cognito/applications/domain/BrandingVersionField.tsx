import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';

import type { UserPoolTier } from '../../cognito-types';
import { EssentialsPlanNote } from '../../components/EssentialsPlanNote';
import type { ManagedLoginVersion } from '../applications-types';
import { BRANDING_VERSION_OPTIONS, isVersionAvailable } from './domain-options';

/** The sign-up and sign-in pages of a prefix or custom domain. */
export function BrandingVersionField({
  poolId,
  tier,
  value,
  onChange,
}: {
  poolId: string;
  /** Undefined until the user pool is loaded. */
  tier: UserPoolTier | undefined;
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
        items={BRANDING_VERSION_OPTIONS.map((option) => {
          const isAvailable = isVersionAvailable(option.value, tier);
          return {
            value: String(option.value),
            label: option.label,
            description: isAvailable ? option.description : <EssentialsPlanNote poolId={poolId} />,
            disabled: !isAvailable && option.value !== value,
          };
        })}
        onChange={({ detail }) => onChange(Number(detail.value) as ManagedLoginVersion)}
      />
    </FormField>
  );
}
