import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Tiles, { type TilesProps } from '@cloudscape-design/components/tiles';

import type { GuardrailTier, TieredPolicy } from '../../safeguards-types';
import { TIER_LABELS } from '../guardrail-tiers';

const TIER_ITEMS: TilesProps.TilesDefinition[] = [
  {
    value: 'CLASSIC' satisfies GuardrailTier,
    label: 'Classic',
    description:
      'Provides established guardrails functionality supporting English, French, and Spanish languages.',
  },
  {
    value: 'STANDARD' satisfies GuardrailTier,
    label: 'Standard',
    description:
      'Provides more robust performance compared to Classic tier and has more comprehensive language and code-related prompt support. Requires Cross-Region inference.',
  },
];

interface TierFieldProps {
  policy: TieredPolicy;
  value: GuardrailTier;
  errorText?: string;
  onChange: (tier: GuardrailTier) => void;
}

/** The safeguard tier of one policy, built without a capture from the user guide. */
export function TierField({ policy, value, errorText, onChange }: TierFieldProps) {
  return (
    <Container header={<Header variant="h2">{TIER_LABELS[policy]}</Header>}>
      <FormField
        stretch
        label="Safeguard tier"
        description="Choose the safeguard tier that your guardrail uses for this policy. The emulator evaluates both tiers in the same way."
        errorText={errorText}
      >
        <Tiles
          value={value}
          items={TIER_ITEMS}
          onChange={({ detail }) => onChange(detail.value as GuardrailTier)}
        />
      </FormField>
    </Container>
  );
}
