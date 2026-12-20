import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Grid, { type GridProps } from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_ACCOUNT_ID } from '../../../config';
import { iamPaths } from '../iam-paths';
import { useAccountSummary } from '../iam-queries';
import { AccountAliasValue } from './AccountAliasValue';
import type { AccountSummary } from '../iam-types';

/** ColumnLayout takes more than 4 columns only with a minimum width; 5 counters need it. */
const COUNTER_MIN_COLUMN_WIDTH = 120;
const REFRESH_LABEL = 'Refresh IAM resources data';
const ADDITIONAL_INFORMATION_LINKS = [
  {
    text: 'Security best practices in IAM',
    href: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html',
  },
  { text: 'IAM documentation', href: 'https://docs.aws.amazon.com/iam/' },
  {
    text: 'Videos, blog posts, and additional resources',
    href: 'https://aws.amazon.com/iam/resources/',
  },
];

// About two thirds and one third of the page, stacked on narrow screens
const COLUMNS: GridProps.ElementDefinition[] = [
  { colspan: { default: 12, m: 8 } },
  { colspan: { default: 12, m: 4 } },
];

interface ResourceCounter {
  label: string;
  href: string;
  count: (summary: AccountSummary) => number;
}

/** In the console's order. The Policies counter counts customer managed policies only. */
const RESOURCE_COUNTERS: ResourceCounter[] = [
  { label: 'User groups', href: iamPaths.groups, count: (summary) => summary.groups },
  { label: 'Users', href: iamPaths.users, count: (summary) => summary.users },
  { label: 'Roles', href: iamPaths.roles, count: (summary) => summary.roles },
  { label: 'Policies', href: iamPaths.policies, count: (summary) => summary.policies },
  {
    label: 'Identity providers',
    href: iamPaths.identityProviders,
    count: (summary) => summary.identityProviders,
  },
];

function ResourceCounters({ summary }: { summary: AccountSummary }) {
  return (
    <ColumnLayout
      columns={RESOURCE_COUNTERS.length}
      minColumnWidth={COUNTER_MIN_COLUMN_WIDTH}
      variant="text-grid"
    >
      {RESOURCE_COUNTERS.map((counter) => (
        <div key={counter.label}>
          <Box variant="awsui-key-label">{counter.label}</Box>
          <RouterLink
            variant="awsui-value-large"
            href={counter.href}
            ariaLabel={`${counter.label} (${counter.count(summary)})`}
          >
            {counter.count(summary)}
          </RouterLink>
        </div>
      ))}
    </ColumnLayout>
  );
}

export function IamDashboardPage() {
  const { data: summary, error, isPending, isFetching, refetch } = useAccountSummary();
  const isRefreshing = isFetching && !isPending;

  function refreshButton() {
    return (
      <Button
        iconName="refresh"
        ariaLabel={REFRESH_LABEL}
        loading={isRefreshing}
        onClick={() => void refetch()}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="IAM Dashboard" />} actions={refreshButton()}>
          IAM Dashboard
        </Header>
      }
    >
      <Grid gridDefinition={COLUMNS}>
        <Container
          header={
            <Header
              variant="h2"
              description="Resources in this AWS Account"
              actions={refreshButton()}
            >
              IAM resources
            </Header>
          }
        >
          <SpaceBetween size="m">
            {error && (
              <ResourceErrorAlert
                error={error}
                resourceLabel="IAM resources"
                onRetry={() => void refetch()}
              />
            )}
            {isPending && <LoadingState text="Loading IAM resources" />}
            {summary && <ResourceCounters summary={summary} />}
          </SpaceBetween>
        </Container>
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">AWS Account</Header>}>
            <KeyValuePairs
              items={[
                {
                  label: 'Account ID',
                  value: <CopyableValue label="Account ID" value={DEFAULT_ACCOUNT_ID} />,
                },
                { label: 'Account Alias', value: <AccountAliasValue /> },
              ]}
            />
          </Container>
          <Container header={<Header variant="h2">Tools</Header>}>
            <SpaceBetween size="xxs">
              <RouterLink href={iamPaths.policySimulator}>Policy simulator</RouterLink>
              <Box variant="p" color="text-body-secondary">
                The simulator evaluates the policies that you choose and determines the effective
                permissions for each of the actions that you specify.
              </Box>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Additional information</Header>}>
            <SpaceBetween size="xs">
              {ADDITIONAL_INFORMATION_LINKS.map((link) => (
                <Link key={link.href} href={link.href} external>
                  {link.text}
                </Link>
              ))}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Grid>
    </ContentLayout>
  );
}
