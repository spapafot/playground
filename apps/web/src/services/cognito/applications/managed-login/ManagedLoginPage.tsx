import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import Tabs from '@cloudscape-design/components/tabs';
import { useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useUserPool } from '../../cognito-queries';
import {
  applicationsPaths,
  cognitoDomainUrl,
  MANAGED_LOGIN_TABS,
  type ManagedLoginTab,
  TAB_SEARCH_PARAM,
} from '../applications-paths';
import { useCustomDomain, useDomain } from '../applications-queries';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { MANAGED_LOGIN_VERSION } from '../domain/domain-options';
import { HostedUiTab } from './HostedUiTab';
import { StylesTable } from './StylesTable';
import { TermsTable } from './TermsTable';

const INTRODUCTION_STEPS = [
  {
    title: '1. Create a style',
    text: 'Create a custom style for an application. Apply the style to a user pool app client.',
  },
  {
    title: '2. Customize the style',
    text: 'Customize your page branding in the branding editor.',
  },
  {
    title: '3. Assign managed login to your user pool domain',
    text: 'Configure a user pool domain to use managed login. Display your new customized authentication component to your users.',
  },
];
const STEP_COLUMNS = 3;

function Introduction() {
  return (
    <ExpandableSection variant="container" headerText="Introducing managed login - new">
      <SpaceBetween size="m">
        <Box variant="p">
          Cognito has a newly updated managed login user experience with easy, comprehensive
          branding customization in the branding editor
        </Box>
        <ColumnLayout columns={STEP_COLUMNS} variant="text-grid">
          {INTRODUCTION_STEPS.map((step) => (
            <div key={step.title}>
              <Box variant="h4">{step.title}</Box>
              <Box variant="p">{step.text}</Box>
            </div>
          ))}
        </ColumnLayout>
      </SpaceBetween>
    </ExpandableSection>
  );
}

/** Where a domain changes its branding version: the page of the only one, or the page of both. */
function updateVersionPath(poolId: string, hasPrefixDomain: boolean, hasCustomDomain: boolean) {
  if (hasPrefixDomain && hasCustomDomain) return applicationsPaths.domain(poolId);
  return hasCustomDomain
    ? applicationsPaths.editCustomDomain(poolId)
    : applicationsPaths.editDomain(poolId);
}

function ManagedLoginSettings({ poolId }: { poolId: string }) {
  const prefixDomain = useDomain(poolId);
  const customDomain = useCustomDomain(poolId);
  const error = prefixDomain.error ?? customDomain.error;
  const isPending = prefixDomain.isPending || customDomain.isPending;
  const managedLoginUrls = [
    ...(prefixDomain.data?.managedLoginVersion === MANAGED_LOGIN_VERSION
      ? [cognitoDomainUrl(prefixDomain.data.prefix)]
      : []),
    ...(customDomain.data?.managedLoginVersion === MANAGED_LOGIN_VERSION
      ? [`https://${customDomain.data.domain}`]
      : []),
  ];

  function retry(): void {
    void prefixDomain.refetch();
    void customDomain.refetch();
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Managed login settings" />}
          description="Customize your built-in sign-up and sign-in pages to your style and branding with an enhanced visual experience and the branding editor. Configure styles and assign them to user pool domains."
        >
          Managed login settings
        </Header>
      }
    >
      {error && <ResourceErrorAlert error={error} resourceLabel="domains" onRetry={retry} />}
      {isPending && !error && <Spinner />}
      {!error && !isPending && (
        <KeyValuePairs
          items={[
            {
              label: 'Domains with managed login branding',
              value: (
                <SpaceBetween size="xxs">
                  {managedLoginUrls.length > 0 ? (
                    managedLoginUrls.map((url) => <Box key={url}>{url}</Box>)
                  ) : (
                    <Box>{EMPTY_VALUE}</Box>
                  )}
                  {(prefixDomain.data || customDomain.data) && (
                    <RouterLink
                      href={updateVersionPath(
                        poolId,
                        Boolean(prefixDomain.data),
                        Boolean(customDomain.data),
                      )}
                    >
                      Update version
                    </RouterLink>
                  )}
                </SpaceBetween>
              ),
            },
          ]}
        />
      )}
    </Container>
  );
}

function isManagedLoginTab(value: string | null): value is ManagedLoginTab {
  return Object.values(MANAGED_LOGIN_TABS).some((tab) => tab === value);
}

/** Capture admin/cognito/16-managed-login; the "Hosted UI (classic)" tab was not captured. */
export function ManagedLoginPage() {
  const { poolId = '' } = useParams();
  const { error } = useUserPool(poolId);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_SEARCH_PARAM);
  const activeTab = isManagedLoginTab(requestedTab)
    ? requestedTab
    : MANAGED_LOGIN_TABS.managedLogin;

  if (isNotFound(error)) return <PoolNotFoundState poolId={poolId} />;

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Managed login" />}>
          Managed login
        </Header>
      }
    >
      <Tabs
        ariaLabel="Managed login tabs"
        activeTabId={activeTab}
        onChange={({ detail }) =>
          setSearchParams({ [TAB_SEARCH_PARAM]: detail.activeTabId }, { replace: true })
        }
        tabs={[
          {
            id: MANAGED_LOGIN_TABS.managedLogin,
            label: 'Managed login',
            content: (
              <SpaceBetween size="l">
                <Introduction />
                <ManagedLoginSettings poolId={poolId} />
                <StylesTable poolId={poolId} />
                <TermsTable poolId={poolId} />
              </SpaceBetween>
            ),
          },
          {
            id: MANAGED_LOGIN_TABS.hostedUi,
            label: 'Hosted UI (classic)',
            content: <HostedUiTab poolId={poolId} />,
          },
        ]}
      />
    </ContentLayout>
  );
}
