import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { formatCognitoDateTime } from '../cognito-format';
import { cognitoPaths, type PoolSection } from '../cognito-paths';
import type { UserPoolDetail } from '../cognito-types';
import { DeleteUserPoolModal } from './DeleteUserPoolModal';
import { formatTier } from './pool-names';
import { PoolContent } from './PoolContent';
import { RenameUserPoolModal } from './RenameUserPoolModal';

const INFORMATION_COLUMNS = 3;
const RECOMMENDATION_COLUMNS = 2;
/** The emulator runs one Region and cannot replicate a pool. */
const REGION_TEXT = 'US East (N. Virginia) - Primary';

interface Recommendation {
  title: string;
  description: string;
  links: { text: string; section: PoolSection }[];
}

/** The console's cards whose targets Playground builds; the others are left out. */
const RECOMMENDATIONS: Recommendation[] = [
  {
    title: 'Apply branding to your managed login pages',
    description:
      'Now that you have login pages, you can customize logo images and the look and feel of your authentication service.',
    links: [{ text: 'Configure styles', section: 'managedLogin' }],
  },
  {
    title: 'Set up passwordless sign-in',
    description:
      'Support passwordless sign-in to your application with one-time codes from email and SMS messages. Support passkey sign-in with biometric devices and hardware security keys.',
    links: [{ text: 'Configure', section: 'signIn' }],
  },
  {
    title: 'Set up MFA',
    description:
      'Improve security for your application with SMS, email, and authenticator-app multi-factor authentication.',
    links: [{ text: 'Edit MFA', section: 'signIn' }],
  },
  {
    title: 'Add sign-in with social providers',
    description:
      'Bring in users with credentials from social identity providers like Login with Amazon, Sign in with Apple, Google, Facebook, or from custom providers that federate with SAML and OIDC.',
    links: [{ text: 'Manage providers', section: 'providers' }],
  },
];

function ExternalUrl({ label, url }: { label: string; url: string }) {
  return (
    <CopyableValue label={label} value={url}>
      <Link external href={url}>
        {url}
      </Link>
    </CopyableValue>
  );
}

function PoolInformation({ pool }: { pool: UserPoolDetail }) {
  return (
    <Container header={<Header variant="h2">User pool information</Header>}>
      {/* Groups fill the columns top to bottom, in the console's order */}
      <KeyValuePairs
        columns={INFORMATION_COLUMNS}
        items={[
          {
            type: 'group',
            items: [
              { label: 'User pool name', value: pool.name },
              {
                label: 'User pool ID',
                value: <CopyableValue label="User pool ID" value={pool.id} />,
              },
              { label: 'ARN', value: <CopyableValue label="ARN" value={pool.arn} /> },
              { label: 'Estimated number of users', value: pool.estimatedNumberOfUsers },
            ],
          },
          {
            type: 'group',
            items: [
              {
                label: 'OpenID Connect configuration URL',
                value: (
                  <ExternalUrl
                    label="OpenID Connect configuration URL"
                    url={pool.openIdConfigurationUrl}
                  />
                ),
              },
              {
                label: 'Token signing key URL',
                value: <ExternalUrl label="token signing key URL" url={pool.tokenSigningKeyUrl} />,
              },
              {
                label: 'Feature plan',
                value: (
                  <RouterLink href={cognitoPaths.section(pool.id, 'featurePlan')}>
                    {formatTier(pool.tier)}
                  </RouterLink>
                ),
              },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Created time', value: formatCognitoDateTime(pool.creationDate) },
              { label: 'Last updated time', value: formatCognitoDateTime(pool.lastModifiedDate) },
              { label: 'Regions', value: REGION_TEXT },
            ],
          },
        ]}
      />
    </Container>
  );
}

function Recommendations({ poolId }: { poolId: string }) {
  return (
    <SpaceBetween size="s">
      <Header variant="h3">Recommendations</Header>
      <ColumnLayout columns={RECOMMENDATION_COLUMNS}>
        {RECOMMENDATIONS.map((recommendation) => (
          <Container key={recommendation.title} fitHeight>
            <SpaceBetween size="xs">
              <Box variant="h4">{recommendation.title}</Box>
              <Box variant="p">{recommendation.description}</Box>
              <SpaceBetween direction="horizontal" size="m">
                {recommendation.links.map((link) => (
                  <RouterLink key={link.text} href={cognitoPaths.section(poolId, link.section)}>
                    {link.text}
                  </RouterLink>
                ))}
              </SpaceBetween>
            </SpaceBetween>
          </Container>
        ))}
      </ColumnLayout>
    </SpaceBetween>
  );
}

function PoolOverview({ pool }: { pool: UserPoolDetail }) {
  const navigate = useNavigate();
  const [openModal, setOpenModal] = useState<'rename' | 'delete' | null>(null);
  const closeModal = () => setOpenModal(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Overview" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setOpenModal('rename')}>Rename</Button>
              <Button onClick={() => setOpenModal('delete')}>Delete user pool</Button>
            </SpaceBetween>
          }
        >
          Overview: {pool.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <PoolInformation pool={pool} />
        <Recommendations poolId={pool.id} />
      </SpaceBetween>
      {openModal === 'rename' && <RenameUserPoolModal pool={pool} onDismiss={closeModal} />}
      {openModal === 'delete' && (
        <DeleteUserPoolModal
          pool={pool}
          onDismiss={closeModal}
          onDeleted={() => navigate(cognitoPaths.userPools)}
        />
      )}
    </ContentLayout>
  );
}

export function OverviewPage() {
  const { poolId = '' } = useParams();
  return <PoolContent poolId={poolId}>{(pool) => <PoolOverview pool={pool} />}</PoolContent>;
}
