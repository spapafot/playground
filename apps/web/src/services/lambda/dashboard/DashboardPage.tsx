import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { formatPackageSize } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { buildAccountWidgets } from '../monitor/metric-widgets';
import { MetricWidgetsContainer } from '../monitor/MetricWidgetsContainer';
import { useAccountMetrics, useAccountSummary, type AccountSummary } from './dashboard-api';

/** The emulator serves only this Region. */
const REGION_NAME = 'US East (N. Virginia)';
const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const BYTES_PER_GIGABYTE = 1024 ** 3;
const PERCENT = 100;

/** "2.4 kB (0% of 75 GB)", the console's Code storage value. */
export function formatCodeStorage(account: AccountSummary): string {
  const used = formatPackageSize(account.codeStorageBytes);
  if (account.codeStorageLimitBytes <= 0) return used;
  const percent = Math.round((PERCENT * account.codeStorageBytes) / account.codeStorageLimitBytes);
  const limit = Math.round(account.codeStorageLimitBytes / BYTES_PER_GIGABYTE);
  return `${used} (${percent}% of ${limit} GB)`;
}

function AccountResources() {
  const { data: account, error, isPending, refetch } = useAccountSummary();
  const loading = isPending ? 'Loading' : undefined;

  return (
    <Container header={<Header variant="h2">Resources for {REGION_NAME}</Header>}>
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="account settings"
          onRetry={() => void refetch()}
        />
      ) : (
        <KeyValuePairs
          columns={4}
          items={[
            {
              label: 'Lambda function(s)',
              value: loading ?? (
                <RouterLink href={lambdaPaths.functions}>{account?.functionCount}</RouterLink>
              ),
            },
            { label: 'Code storage', value: loading ?? (account && formatCodeStorage(account)) },
            { label: 'Full account concurrency', value: loading ?? account?.concurrentExecutions },
            {
              label: 'Unreserved account concurrency',
              value: loading ?? account?.unreservedConcurrentExecutions,
            },
          ]}
        />
      )}
    </Container>
  );
}

/** The side navigation's Dashboard: account resources and account-level metrics. */
export function DashboardPage() {
  const navigate = useNavigate();
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const metrics = useAccountMetrics(range);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <Button variant="primary" onClick={() => navigate(lambdaPaths.createFunction)}>
            Create function
          </Button>
        }
      >
        Dashboard
      </Header>
      <AccountResources />
      <MetricWidgetsContainer
        title="Account-level metrics"
        description="Lambda sends runtime metrics for your functions to Amazon CloudWatch. The metrics shown are an aggregate view of all functions in this Region."
        range={range}
        onRangeChange={setRange}
        result={metrics}
        buildWidgets={buildAccountWidgets}
      />
    </SpaceBetween>
  );
}
