import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION } from '../../../config';
import { regionName as nameOfRegion } from '../../secretsmanager/replica-regions';
import { applicationsPaths } from '../applications/applications-paths';
import { useAppClients } from '../applications/applications-queries';
import { formatCognitoDateTime } from '../cognito-format';
import { cognitoPaths, type PoolSection } from '../cognito-paths';
import type { UserPoolDetail } from '../cognito-types';
import { useReplicas } from '../replicas/replicas-queries';
import { DeleteUserPoolModal } from './DeleteUserPoolModal';
import { formatTier } from './pool-names';
import { PoolContent } from './PoolContent';
import { RenameUserPoolModal } from './RenameUserPoolModal';

const INFORMATION_COLUMNS = 3;
const RECOMMENDATION_COLUMNS = 2;

interface Recommendation {
  title: string;
  description: string;
  link: { text: string; section: PoolSection };
}

/** The console's cards after the first one, which names an app client. */
const RECOMMENDATIONS: Recommendation[] = [
  {
    title: 'Apply branding to your managed login pages',
    description:
      'Now that you have login pages, you can customize logo images and the look and feel of your authentication service.',
    link: { text: 'Configure styles', section: 'managedLogin' },
  },
  {
    title: 'Detect risks and protect users',
    description:
      'Activate threat protection and get runtime analysis of risk factors when users connect to your application.',
    link: { text: 'Add threat protection', section: 'threatProtection' },
  },
  {
    title: 'Set up passwordless sign-in',
    description:
      'Support passwordless sign-in to your application with one-time codes from email and SMS messages. Support passkey sign-in with biometric devices and hardware security keys.',
    link: { text: 'Configure', section: 'signIn' },
  },
  {
    title: 'Set up MFA',
    description:
      'Improve security for your application with SMS, email, and authenticator-app multi-factor authentication.',
    link: { text: 'Edit MFA', section: 'signIn' },
  },
  {
    title: 'Add sign-in with social providers',
    description:
      'Bring in users with credentials from social identity providers like Login with Amazon, Sign in with Apple, Google, Facebook, or from custom providers that federate with SAML and OIDC.',
    link: { text: 'Manage providers', section: 'providers' },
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

/** The Region of the pool, and the ones of its replicas. */
function PoolRegions({ poolId }: { poolId: string }) {
  const { data: replicas } = useReplicas(poolId);
  const regions = replicas ?? [{ regionName: DEFAULT_REGION, role: null }];
  return (
    <SpaceBetween size="xxs">
      {regions.map(({ regionName, role }) => (
        <SpaceBetween key={regionName} direction="horizontal" size="xs">
          <span>
            {nameOfRegion(regionName)}
            {role && <i> - {role === 'PRIMARY' ? 'Primary' : 'Secondary'}</i>}
          </span>
          {regionName === DEFAULT_REGION && <Badge>Current Region</Badge>}
        </SpaceBetween>
      ))}
      <RouterLink href={cognitoPaths.section(poolId, 'multiRegionReplication')}>
        Create a replica user pool
      </RouterLink>
    </SpaceBetween>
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
              { label: 'Regions', value: <PoolRegions poolId={pool.id} /> },
            ],
          },
        ]}
      />
    </Container>
  );
}

function RecommendationCard({
  title,
  description,
  link,
}: {
  title: ReactNode;
  description: string;
  link: { text: string; href: string };
}) {
  return (
    <Container fitHeight>
      <SpaceBetween size="xs">
        <Box variant="h4">{title}</Box>
        <Box variant="p" color="text-body-secondary">
          {description}
        </Box>
        <RouterLink href={link.href}>{link.text}</RouterLink>
      </SpaceBetween>
    </Container>
  );
}

/** The guide is about one app client; the console names one of the pool in the card. */
function SetUpAppCard({ poolId }: { poolId: string }) {
  const { data: appClients } = useAppClients(poolId);
  const appClient = appClients?.[0];
  return (
    <RecommendationCard
      title={
        appClient ? (
          <>
            Set up your app:{' '}
            <RouterLink href={applicationsPaths.appClient(poolId, appClient.clientId)}>
              {appClient.clientName}
            </RouterLink>
          </>
        ) : (
          'Set up your app'
        )
      }
      description="Want to set up your application for Amazon Cognito? Our quick setup guides will get you started."
      link={
        appClient
          ? {
              text: 'View quick setup guide',
              href: applicationsPaths.quickSetupGuide(poolId, appClient.clientId),
            }
          : { text: 'Go to App clients', href: applicationsPaths.appClients(poolId) }
      }
    />
  );
}

function Recommendations({ poolId }: { poolId: string }) {
  return (
    <SpaceBetween size="s">
      <Header variant="h3">Recommendations</Header>
      <ColumnLayout columns={RECOMMENDATION_COLUMNS}>
        <SetUpAppCard poolId={poolId} />
        {RECOMMENDATIONS.map(({ title, description, link }) => (
          <RecommendationCard
            key={title}
            title={title}
            description={description}
            link={{ text: link.text, href: cognitoPaths.section(poolId, link.section) }}
          />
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
