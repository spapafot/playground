import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Icon from '@cloudscape-design/components/icon';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import type { UserPoolDetail } from '../cognito-types';
import { formatTier } from './pool-names';
import type { SwitchableTier } from './pools-types';
import { SwitchPlanModal } from './SwitchPlanModal';
import './plan-details.css';

const PRICING_URL = 'https://aws.amazon.com/cognito/pricing/';
const PRICING_CALCULATOR_URL = 'https://calculator.aws/';

type Availability = 'both' | 'plus' | 'add-on';

interface PlanFeature {
  name: string;
  availability: Availability;
}

const PLAN_FEATURES: PlanFeature[] = [
  ...[
    '99.9% availability service level agreement',
    '40 million users or more',
    'Sign-in with social, SAML, and OIDC providers',
    'Sign-in with username and password',
    'MFA with authenticator apps and SMS one-time codes',
    'Custom runtime actions with Lambda triggers',
    'Customize managed login pages with CSS',
    'Customize managed login pages with a branding editor',
    'MFA with email one-time codes',
    'Passwordless sign-in with one-time codes',
    'Passkey sign-in with biometrics and hardware keys',
    'Refresh token rotation',
    'Dynamic client registration',
    'Step-up authentication and custom ACR level names',
    'Session tracking',
    'Client ID metadata documents (CIMD)',
    'Recover your user pool to an earlier point in time',
    'Token exchange',
    'Prevent reuse of recent passwords',
    'Customize access token scopes and claims at runtime',
  ].map((name): PlanFeature => ({ name, availability: 'both' })),
  ...[
    'Protect against unsafe passwords',
    'Protect against malicious sign-in attempts',
    'Log and analyze user activity',
    'Export user activity logs',
  ].map((name): PlanFeature => ({ name, availability: 'plus' })),
  { name: 'Multi-Region replication', availability: 'add-on' },
];

interface PlanDefinition {
  tier: SwitchableTier;
  description: ReactNode;
}

const PLANS: PlanDefinition[] = [
  {
    tier: 'ESSENTIALS',
    description: (
      <>
        The core set of features for <b>frictionless</b> authentication with Amazon Cognito user
        pools.
      </>
    ),
  },
  {
    tier: 'PLUS',
    description: (
      <>
        An enhanced set of user pool features for applications that require more <b>security</b>{' '}
        options.
      </>
    ),
  },
];

function availabilityCell(feature: PlanFeature, tier: SwitchableTier): ReactNode {
  if (feature.availability === 'add-on') return 'Add-on';
  const included = feature.availability === 'both' || tier === 'PLUS';
  return included ? <Icon name="check" variant="success" ariaLabel="Included" /> : null;
}

function PlanHead({
  plan,
  isCurrent,
  onSwitch,
}: {
  plan: PlanDefinition;
  isCurrent: boolean;
  onSwitch: (tier: SwitchableTier) => void;
}) {
  const planName = formatTier(plan.tier);
  return (
    <div className="playground-cognito-plans-head">
      <div className="playground-cognito-plans-bar">{isCurrent && 'Current plan'}</div>
      <div className="playground-cognito-plans-head-content">
        <div>
          <Box variant="h2">{planName}</Box>
          <Box variant="p" color="text-body-secondary">
            {plan.description}
          </Box>
        </div>
        {!isCurrent && <Button onClick={() => onSwitch(plan.tier)}>Switch to {planName}</Button>}
      </div>
    </div>
  );
}

function PlanIntroduction() {
  return (
    <SpaceBetween size="xs">
      <Box variant="h2">Plan details</Box>
      <Box variant="p" color="text-body-secondary">
        Choose a plan with the set of features that fit your applications. Your plan selection
        applies only to the current user pool.
      </Box>
      <Link external href={PRICING_URL}>
        Learn more about pricing
      </Link>
      <Link external href={PRICING_CALCULATOR_URL}>
        AWS pricing calculator
      </Link>
    </SpaceBetween>
  );
}

export function PlanDetails({ pool }: { pool: UserPoolDetail }) {
  const [switchingTo, setSwitchingTo] = useState<SwitchableTier | null>(null);
  const columnClass = (tier: SwitchableTier) =>
    pool.tier === tier ? 'playground-cognito-plans-current' : 'playground-cognito-plans-other';
  return (
    <div className="playground-cognito-plans">
      <table aria-label="Plan details">
        <colgroup>
          <col />
          <col span={PLANS.length} />
        </colgroup>
        <thead>
          <tr>
            <td>
              <PlanIntroduction />
            </td>
            {PLANS.map((plan) => (
              <th key={plan.tier} scope="col" className={columnClass(plan.tier)}>
                <PlanHead
                  plan={plan}
                  isCurrent={pool.tier === plan.tier}
                  onSwitch={setSwitchingTo}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PLAN_FEATURES.map((feature) => (
            <tr key={feature.name}>
              <th scope="row">{feature.name}</th>
              {PLANS.map(({ tier }) => (
                <td key={tier} className={columnClass(tier)}>
                  {availabilityCell(feature, tier)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {switchingTo && (
        <SwitchPlanModal pool={pool} tier={switchingTo} onDismiss={() => setSwitchingTo(null)} />
      )}
    </div>
  );
}
