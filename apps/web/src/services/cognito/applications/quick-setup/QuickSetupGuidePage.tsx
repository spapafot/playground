import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useHealth } from '../../../../api/queries';
import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { JsonBlock } from '../../../../components/JsonBlock';
import { RouterLink } from '../../../../components/RouterLink';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { PoolContent } from '../../pools/PoolContent';
import { AppClientLoader } from '../app-clients/AppClientLoader';
import { applicationsPaths } from '../applications-paths';
import type { AppClientDetail } from '../applications-types';
import { emulatorDomainUrl, loginPageUrl } from '../login-urls';
import { LoginPageAddress } from '../LoginPageAddress';
import type { GuidePlatform, GuideStep, GuideValues } from './guide-types';
import { isMachineClient, platformsOf, toGuideValues } from './quick-setup-guide';

const VALUE_COLUMNS = 2;

interface GuideProps {
  pool: UserPoolDetail;
  appClient: AppClientDetail;
}

/** The example code has placeholders for what the pool and the client do not have yet. */
function MissingSettings({ pool, appClient }: GuideProps) {
  const needsReturnUrl = !isMachineClient(appClient) && appClient.callbackUrls.length === 0;
  const needsDomain = emulatorDomainUrl(pool) === null;
  if (!needsReturnUrl && !needsDomain) return null;
  return (
    <Alert type="info" header="The example code is not complete">
      <SpaceBetween size="xxs">
        {needsDomain && (
          <span>
            The user pool has no domain for its login pages and OAuth endpoints.{' '}
            <RouterLink href={applicationsPaths.domain(pool.id)}>Create a domain</RouterLink>
          </span>
        )}
        {needsReturnUrl && (
          <span>
            The app client has no return URL.{' '}
            <RouterLink href={applicationsPaths.editLoginPages(pool.id, appClient.clientId)}>
              Edit login pages
            </RouterLink>
          </span>
        )}
      </SpaceBetween>
    </Alert>
  );
}

function Steps({ steps }: { steps: GuideStep[] }) {
  return (
    <SpaceBetween size="l">
      {steps.map((step, index) => (
        <SpaceBetween key={step.title} size="xs">
          <Box variant="h3">
            {index + 1}. {step.title}
          </Box>
          {step.text && <Box variant="p">{step.text}</Box>}
          {step.code && <JsonBlock text={step.code} label={step.title} showCopyButton />}
        </SpaceBetween>
      ))}
    </SpaceBetween>
  );
}

function ValueList({ values }: { values: GuideValues }) {
  const items = [
    { label: 'Client ID', value: values.clientId },
    { label: 'Return URL', value: values.returnUrl },
    { label: 'Scopes', value: values.scopes.join(' ') },
    { label: 'Token issuer', value: values.issuer },
    { label: 'Token signing key URL', value: values.signingKeysUrl },
    { label: 'Domain URL', value: values.domainUrl },
  ];
  return (
    <ExpandableSection headerText="Values for other platforms">
      <KeyValuePairs
        columns={VALUE_COLUMNS}
        items={items.map(({ label, value }) => ({
          label,
          value: <CopyableValue label={label} value={value} />,
        }))}
      />
    </ExpandableSection>
  );
}

function PlatformGuide({ pool, appClient }: GuideProps) {
  const platforms = platformsOf(appClient);
  const [platform, setPlatform] = useState<GuidePlatform | undefined>(platforms[0]);
  const health = useHealth();
  const values = toGuideValues(pool, appClient, health.data?.caFile);
  const note = platform?.emulatorNote?.(values);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The code uses the emulator. For AWS, replace the domain URL and the token signing key URL with the ones of your user pool there."
        >
          Quick setup guide
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="What's the development platform for your application?" stretch>
          <Tiles
            ariaLabel="Development platform"
            value={platform?.id ?? null}
            items={platforms.map(({ id, label, description }) => ({
              value: id,
              label,
              description,
            }))}
            onChange={({ detail }) => setPlatform(platforms.find(({ id }) => id === detail.value))}
          />
        </FormField>
        {note && <Alert type="info">{note}</Alert>}
        {platform && <Steps steps={platform.steps(values)} />}
        <ValueList values={values} />
      </SpaceBetween>
    </Container>
  );
}

function QuickSetupGuide({ pool, appClient }: GuideProps) {
  const navigate = useNavigate();
  const loginUrl = loginPageUrl(pool, appClient);
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Quick setup guide" />}>
          Set up your application: {appClient.clientName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <MissingSettings pool={pool} appClient={appClient} />
        {loginUrl && (
          <Container
            header={
              <Header
                variant="h2"
                description="Your user pool has sign-in pages that your application can send its users to."
              >
                Check out your sign-in page
              </Header>
            }
          >
            <LoginPageAddress url={loginUrl} />
          </Container>
        )}
        <PlatformGuide pool={pool} appClient={appClient} />
        <Box float="right">
          <Button
            variant="primary"
            onClick={() => navigate(cognitoPaths.section(pool.id, 'overview'))}
          >
            Go to overview
          </Button>
        </Box>
      </SpaceBetween>
    </ContentLayout>
  );
}

/** Built without a capture. The set-up wizard opens it once the user directory is created. */
export function QuickSetupGuidePage() {
  const { poolId = '', clientId = '' } = useParams();
  return (
    <PoolContent poolId={poolId}>
      {(pool) => (
        <AppClientLoader poolId={poolId} clientId={clientId}>
          {(appClient) => <QuickSetupGuide pool={pool} appClient={appClient} />}
        </AppClientLoader>
      )}
    </PoolContent>
  );
}
