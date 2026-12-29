import Alert from '@cloudscape-design/components/alert';
import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Icon from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { useFollowLink } from '../../../components/RouterLink';
import { ssmPaths } from '../ssm-paths';
import type { ParameterTier } from '../ssm-types';
import './tier-field.css';

const STANDARD_FEATURES = [
  'Store up to 10,000 parameters',
  'Parameter size up to 4 KB',
  'No additional charge',
  'Supports common validated data types',
];
// Left out: "Cross-account sharing", as the emulator has one account, and "Store up to 100,000
// parameters", as it takes 10,000 in both tiers
const ADVANCED_FEATURES = [
  'Parameter size up to 8 KB (2x storage)',
  'Support expiration and "no change" notifications',
  'Supports all Standard data types plus additional validated types',
];
const NO_WAY_BACK_TEXT = 'An advanced parameter cannot become a standard one again.';

interface TierFieldProps {
  value: ParameterTier;
  onChange: (tier: ParameterTier) => void;
  /** The tier of a stored parameter: from the advanced one there is no way back. */
  storedTier?: ParameterTier;
}

function StandardFeatures() {
  return (
    <>
      <Box color="text-body-secondary" fontSize="body-s" padding={{ top: 'xxs' }}>
        Use for: Configuration values
      </Box>
      <ul className="ssm-tier-features">
        {STANDARD_FEATURES.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
    </>
  );
}

function AdvancedFeatures() {
  return (
    <>
      <Box color="text-status-info" fontSize="body-s" fontWeight="bold" padding={{ top: 'xxs' }}>
        Use for: Production workloads, large configurations, compliance
      </Box>
      <ul className="ssm-tier-features ssm-tier-features--advanced">
        {ADVANCED_FEATURES.map((feature) => (
          <li key={feature}>
            <Icon name="check" size="small" /> {feature}
          </li>
        ))}
      </ul>
    </>
  );
}

export function TierField({ value, onChange, storedTier }: TierFieldProps) {
  const followLink = useFollowLink();
  const isAdvancedForGood = storedTier === 'Advanced';

  return (
    <FormField
      label="Tier"
      description="Parameter Store offers standard and advanced parameters."
      constraintText={isAdvancedForGood ? NO_WAY_BACK_TEXT : undefined}
      stretch
    >
      <SpaceBetween size="l">
        <Alert
          type="info"
          header="Tip: Set your preferred default tier"
          action={
            <Button href={ssmPaths.manageSettings} onFollow={followLink}>
              Manage settings
            </Button>
          }
        >
          Enable Advanced Tier to support larger parameter sizes and unlock additional features.
        </Alert>
        <Tiles
          columns={2}
          ariaLabel="Tier"
          value={value}
          items={[
            {
              value: 'Standard',
              label: 'Standard',
              description: <StandardFeatures />,
              disabled: isAdvancedForGood,
            },
            {
              value: 'Advanced',
              label: (
                <>
                  <b>Advanced</b> <Badge color="blue">Premium</Badge>
                </>
              ),
              description: <AdvancedFeatures />,
            },
          ]}
          onChange={({ detail }) => onChange(detail.value as ParameterTier)}
        />
      </SpaceBetween>
    </FormField>
  );
}
