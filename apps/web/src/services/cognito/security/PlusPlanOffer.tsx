import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { cognitoPaths } from '../cognito-paths';
import type { UserPoolDetail } from '../cognito-types';
import { SwitchPlanModal } from '../pools/SwitchPlanModal';

const FEATURE_PLANS_URL =
  'https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-sign-in-feature-plans.html';

const UNUSUAL_SESSION_TEXT =
  "Determine if a user's session has unusual behavior that suggests malicious activity. Configure your user pool to automatically respond and secure the user account.";

/** The console also lists the longer recovery window, which the emulator does not support. */
const PLUS_FEATURES = [
  { title: 'Protect against malicious sign-in attempts', text: UNUSUAL_SESSION_TEXT },
  {
    title: 'Protect against unsafe passwords',
    text: "Determine if a user's password is on a list of leaked credentials and take action against the risk.",
  },
  {
    title: 'Log and analyze user activity',
    text: 'Generate logs, risk ratings, and CloudWatch metrics from user authentication activity in your user pool.',
  },
  { title: 'Monitor authentication activities for analysis', text: UNUSUAL_SESSION_TEXT },
];

interface PlusPlanOfferProps {
  pool: UserPoolDetail;
  /** Ends the sentence "Switch to the Plus plan ...", for example "to use threat protection!". */
  purpose: string;
}

/** What the Plus plan pages show for a user pool on another plan. */
export function PlusPlanOffer({ pool, purpose }: PlusPlanOfferProps) {
  const [isSwitching, setIsSwitching] = useState(false);
  return (
    <>
      <Container
        footer={
          <ExpandableSection headerText="Why should I switch to Plus plan?" defaultExpanded>
            <ColumnLayout columns={2} variant="text-grid">
              {PLUS_FEATURES.map(({ title, text }) => (
                <div key={title}>
                  <SpaceBetween direction="horizontal" size="xxs">
                    <Box fontWeight="bold">{title}</Box>
                    <InfoLink topic={title} />
                  </SpaceBetween>
                  <Box color="text-body-secondary">{text}</Box>
                </div>
              ))}
            </ColumnLayout>
          </ExpandableSection>
        }
      >
        <SpaceBetween size="m">
          <Box variant="h2" fontSize="heading-xl" fontWeight="light">
            Switch to the <b>Plus plan</b> {purpose}
          </Box>
          <Box color="text-body-secondary">
            This feature is offered in the Plus plan. To access new features, switch your feature
            plan.{' '}
            <Link external href={FEATURE_PLANS_URL}>
              Learn more
            </Link>
          </Box>
          <SpaceBetween direction="horizontal" size="l" alignItems="center">
            <Button variant="primary" onClick={() => setIsSwitching(true)}>
              Switch to Plus
            </Button>
            <RouterLink href={cognitoPaths.section(pool.id, 'featurePlan')}>View plans</RouterLink>
          </SpaceBetween>
        </SpaceBetween>
      </Container>
      {isSwitching && (
        <SwitchPlanModal pool={pool} tier="PLUS" onDismiss={() => setIsSwitching(false)} />
      )}
    </>
  );
}
