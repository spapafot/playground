import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatCognitoDateTime } from '../../cognito-format';
import { useUserPool } from '../../cognito-queries';
import { ClientThreatProtection } from '../../security/threat-protection/ClientThreatProtection';
import { applicationsPaths } from '../applications-paths';
import { useAppClient, useClientSecret } from '../applications-queries';
import type { AppClientDetail } from '../applications-types';
import { loginPageUrl } from '../login-urls';
import { LoginPageAddress } from '../LoginPageAddress';
import {
  authFlowLabel,
  formatEnabled,
  formatMinutes,
  formatTokenValidity,
  identityProviderLabel,
  oauthFlowLabel,
} from './app-client-options';
import { AttributePermissionsTable } from './AttributePermissionsTable';
import { ClientSecretsTable } from './ClientSecretsTable';
import { EditButton } from './EditButton';

const DETAIL_COLUMNS = 3;
const SECRET_MASK = '•'.repeat(24);

function ValueList({ values }: { values: readonly string[] }) {
  if (values.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      {values.map((value) => (
        <Box key={value} variant="span" display="block">
          {value}
        </Box>
      ))}
    </SpaceBetween>
  );
}

/** The secret is read only while it is shown. */
function ClientSecretValue({ poolId, clientId }: { poolId: string; clientId: string }) {
  const [isShown, setIsShown] = useState(false);
  const secret = useClientSecret(poolId, clientId, isShown);

  function renderSecret(): ReactNode {
    if (!isShown) return SECRET_MASK;
    if (secret.error) {
      return (
        <StatusIndicator type="error">
          Failed to load the client secret: {secret.error.message}
        </StatusIndicator>
      );
    }
    return secret.data ? (
      <CopyableValue label="Client secret" value={secret.data} />
    ) : (
      <StatusIndicator type="loading">Loading client secret</StatusIndicator>
    );
  }

  return (
    <SpaceBetween size="xxs">
      {renderSecret()}
      <Button variant="inline-link" onClick={() => setIsShown((shown) => !shown)}>
        {isShown ? 'Hide client secret' : 'Show client secret'}
      </Button>
    </SpaceBetween>
  );
}

function InformationContainer({
  poolId,
  appClient,
}: {
  poolId: string;
  appClient: AppClientDetail;
}) {
  const { tokenValidity } = appClient;
  const items: { label: string; value: ReactNode }[] = [
    { label: 'App client name', value: appClient.clientName },
    {
      label: 'Client ID',
      value: <CopyableValue label="Client ID" value={appClient.clientId} />,
    },
    {
      label: 'Client secret',
      value: appClient.hasClientSecret ? (
        <ClientSecretValue poolId={poolId} clientId={appClient.clientId} />
      ) : (
        EMPTY_VALUE
      ),
    },
    {
      label: 'Authentication flows',
      value: <ValueList values={appClient.explicitAuthFlows.map(authFlowLabel)} />,
    },
    {
      label: 'Authentication flow session duration',
      value: formatMinutes(appClient.authSessionValidityMinutes),
    },
    { label: 'Refresh token expiration', value: formatTokenValidity(tokenValidity.refreshToken) },
    { label: 'Access token expiration', value: formatTokenValidity(tokenValidity.accessToken) },
    { label: 'ID token expiration', value: formatTokenValidity(tokenValidity.idToken) },
    { label: 'Token revocation', value: formatEnabled(appClient.enableTokenRevocation) },
    {
      label: 'Prevent user existence errors',
      value: formatEnabled(appClient.preventUserExistenceErrors),
    },
    { label: 'Created time', value: formatCognitoDateTime(appClient.creationDate) },
    { label: 'Last updated time', value: formatCognitoDateTime(appClient.lastModifiedDate) },
  ];
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="App client information" />}
          actions={
            <EditButton
              href={applicationsPaths.editAppClientInformation(poolId, appClient.clientId)}
              label="Edit app client information"
            />
          }
        >
          App client information
        </Header>
      }
    >
      <KeyValuePairs columns={DETAIL_COLUMNS} items={items} />
    </Container>
  );
}

function LoginPagesContainer({
  poolId,
  appClient,
}: {
  poolId: string;
  appClient: AppClientDetail;
}) {
  const { data: pool } = useUserPool(poolId);
  const loginUrl = pool ? loginPageUrl(pool, appClient) : null;
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Login pages" />}
          description="The OAuth 2.0 settings that the managed login pages and the authorization server use for this app client."
          actions={
            <EditButton
              href={applicationsPaths.editLoginPages(poolId, appClient.clientId)}
              label="Edit login pages"
            />
          }
        >
          Login pages
        </Header>
      }
    >
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Allowed callback URLs', value: <ValueList values={appClient.callbackUrls} /> },
          { label: 'Allowed sign-out URLs', value: <ValueList values={appClient.logoutUrls} /> },
          {
            label: 'Identity providers',
            value: (
              <ValueList values={appClient.supportedIdentityProviders.map(identityProviderLabel)} />
            ),
          },
          {
            label: 'OAuth grant types',
            value: <ValueList values={appClient.allowedOAuthFlows.map(oauthFlowLabel)} />,
          },
          {
            label: 'OpenID Connect scopes',
            value: <ValueList values={appClient.allowedOAuthScopes} />,
          },
          ...(loginUrl
            ? [{ label: 'Login page URL', value: <LoginPageAddress url={loginUrl} /> }]
            : []),
        ]}
      />
    </Container>
  );
}

/** Built without a capture, from the console's app client sections. */
export function AppClientDetailPage() {
  const navigate = useNavigate();
  const { poolId = '', clientId = '' } = useParams();
  const { data: appClient, error, isPending, refetch } = useAppClient(poolId, clientId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="App client not found"
        message={`The app client ${clientId} does not exist in this user pool.`}
        backHref={applicationsPaths.appClients(poolId)}
        backText="Go to App clients"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="App client" />}
          actions={
            <Button
              disabled={!appClient}
              onClick={() => navigate(applicationsPaths.quickSetupGuide(poolId, clientId))}
            >
              View quick setup guide
            </Button>
          }
        >
          App client: {appClient?.clientName ?? clientId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="app client"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading app client" />}
        {appClient && <InformationContainer poolId={poolId} appClient={appClient} />}
        {appClient && <LoginPagesContainer poolId={poolId} appClient={appClient} />}
        {appClient && <AttributePermissionsTable poolId={poolId} appClient={appClient} />}
        {appClient && <ClientThreatProtection poolId={poolId} clientId={clientId} />}
        {appClient?.hasClientSecret && <ClientSecretsTable poolId={poolId} clientId={clientId} />}
      </SpaceBetween>
    </ContentLayout>
  );
}
