import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useProvisionedLimit } from './pools-queries';
import {
  PROVISIONED_LIMIT_CATEGORIES,
  type ProvisionedLimit,
  type ProvisionedLimitCategory,
} from './pools-types';
import { UserPoolsTabs } from './UserPoolsTabs';

const PRICING_URL = 'https://aws.amazon.com/cognito/pricing/';
const CATEGORY_OPERATIONS_URL =
  'https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html';
const DESCRIPTION =
  'View and manage provisioned API rate limits for your user pools in this region. These ' +
  'limits apply at the account level across all user pools. Provisioning above the free tier ' +
  'can add cost to your bill.';

const CATEGORY_OPTIONS: SelectProps.Option[] = PROVISIONED_LIMIT_CATEGORIES.map((category) => ({
  value: category,
  label: category,
}));

function formatRate(value: number | null): string {
  return value === null ? EMPTY_VALUE : `${value} requests per second`;
}

function LimitDetails({ limit }: { limit: ProvisionedLimit }) {
  return (
    <KeyValuePairs
      columns={2}
      items={[
        { label: 'Provisioned limit', value: formatRate(limit.provisionedLimitValue) },
        { label: 'Free limit', value: formatRate(limit.freeLimitValue) },
      ]}
    />
  );
}

function CategoryLimit({ category }: { category: ProvisionedLimitCategory | null }) {
  const { data: limit, error, refetch } = useProvisionedLimit(category);

  if (category === null) {
    return (
      <Box color="text-body-secondary">
        Select an API category to view its provisioned limit details.
      </Box>
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="provisioned limit"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!limit) {
    return <StatusIndicator type="loading">Loading provisioned limit</StatusIndicator>;
  }
  return <LimitDetails limit={limit} />;
}

/** Read-only: UpdateProvisionedLimit has open emulator bugs and its console flow was not captured. */
export function ProvisionedLimitsPage() {
  const [category, setCategory] = useState<ProvisionedLimitCategory | null>(null);
  const selectedOption = CATEGORY_OPTIONS.find((option) => option.value === category) ?? null;

  return (
    <UserPoolsTabs activeTabId="provisioned-limits">
      <SpaceBetween size="l">
        <Alert type="info">
          This is an account-level setting. Changes apply to all user pools in this region.
        </Alert>
        <Header
          variant="h1"
          info={<InfoLink topic="Provisioned limits" />}
          description={
            <>
              {DESCRIPTION}{' '}
              <Link external href={PRICING_URL}>
                Learn more about API quotas pricing
              </Link>
            </>
          }
        >
          Provisioned limits
        </Header>
        <Container>
          <SpaceBetween size="l">
            <FormField
              label="Choose API category"
              info={<InfoLink topic="Choose API category" />}
              secondaryControl={
                <Link external href={CATEGORY_OPERATIONS_URL}>
                  View included operations per category
                </Link>
              }
            >
              <Select
                selectedOption={selectedOption}
                options={CATEGORY_OPTIONS}
                placeholder="Choose a category"
                onChange={({ detail }) =>
                  setCategory((detail.selectedOption.value as ProvisionedLimitCategory) ?? null)
                }
              />
            </FormField>
            <CategoryLimit category={category} />
          </SpaceBetween>
        </Container>
      </SpaceBetween>
    </UserPoolsTabs>
  );
}
