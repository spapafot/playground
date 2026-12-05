import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Icon from '@cloudscape-design/components/icon';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import type { UserPoolDetail } from '../cognito-types';
import { formatTier } from './pool-names';
import { PoolContent } from './PoolContent';
import { useSetFeaturePlan } from './pools-queries';
import type { SwitchableTier } from './pools-types';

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
  return included ? <Icon name="status-positive" variant="success" ariaLabel="Included" /> : null;
}

function PlanHeader({
  plan,
  currentTier,
  onSwitch,
}: {
  plan: PlanDefinition;
  currentTier: UserPoolDetail['tier'];
  onSwitch: (tier: SwitchableTier) => void;
}) {
  const planName = formatTier(plan.tier);
  return (
    <SpaceBetween size="xs">
      {currentTier === plan.tier ? (
        <Box variant="small" fontWeight="bold">
          Current plan
        </Box>
      ) : (
        <Button onClick={() => onSwitch(plan.tier)}>Switch to {planName}</Button>
      )}
      <Box variant="h3">{planName}</Box>
      <Box variant="p" fontWeight="normal">
        {plan.description}
      </Box>
    </SpaceBetween>
  );
}

function SwitchPlanModal({
  pool,
  tier,
  onDismiss,
}: {
  pool: UserPoolDetail;
  tier: SwitchableTier;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const switchPlan = useSetFeaturePlan();
  const planName = formatTier(tier);

  function confirm(): void {
    switchPlan.mutate(
      { poolId: pool.id, value: tier },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `User pool ${pool.name} switched to the ${planName} plan.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <Modal
      visible
      header={`Switch to ${planName}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={switchPlan.isPending} onClick={confirm}>
              Switch to {planName}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          The user pool <b>{pool.name}</b> moves from the {formatTier(pool.tier)} plan to the{' '}
          {planName} plan. The plan applies only to this user pool.
        </Box>
        {switchPlan.error && (
          <Alert type="error" header={`Failed to switch to ${planName}`}>
            {switchPlan.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}

function PlanDetails({ pool }: { pool: UserPoolDetail }) {
  const [switchingTo, setSwitchingTo] = useState<SwitchableTier | null>(null);

  const columnDefinitions: TableProps.ColumnDefinition<PlanFeature>[] = [
    {
      id: 'feature',
      header: (
        <SpaceBetween size="xs">
          <Box variant="p" fontWeight="normal">
            Choose a plan with the set of features that fit your applications. Your plan selection
            applies only to the current user pool.
          </Box>
          <SpaceBetween direction="horizontal" size="m">
            <Link external href={PRICING_URL}>
              Learn more about pricing
            </Link>
            <Link external href={PRICING_CALCULATOR_URL}>
              AWS pricing calculator
            </Link>
          </SpaceBetween>
        </SpaceBetween>
      ),
      cell: (feature) => feature.name,
      isRowHeader: true,
    },
    ...PLANS.map((plan): TableProps.ColumnDefinition<PlanFeature> => ({
      id: plan.tier,
      header: <PlanHeader plan={plan} currentTier={pool.tier} onSwitch={setSwitchingTo} />,
      cell: (feature) => availabilityCell(feature, plan.tier),
    })),
  ];

  return (
    <Container header={<Header variant="h2">Plan details</Header>}>
      <Table
        variant="borderless"
        wrapLines
        items={PLAN_FEATURES}
        trackBy="name"
        columnDefinitions={columnDefinitions}
        ariaLabels={{ tableLabel: 'Plan details' }}
      />
      {switchingTo && (
        <SwitchPlanModal pool={pool} tier={switchingTo} onDismiss={() => setSwitchingTo(null)} />
      )}
    </Container>
  );
}

export function FeaturePlanPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout header={<Header variant="h1">Feature plan</Header>}>
      <PoolContent poolId={poolId}>
        {(pool) => (
          <SpaceBetween size="l">
            {pool.tier === 'LITE' && <Alert type="info">This user pool is on the Lite plan.</Alert>}
            <PlanDetails pool={pool} />
          </SpaceBetween>
        )}
      </PoolContent>
    </ContentLayout>
  );
}
