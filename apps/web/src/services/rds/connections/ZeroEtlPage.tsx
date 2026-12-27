import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { rdsPaths } from '../rds-paths';
import { useIntegrations } from './connections-queries';
import type { Integration } from './connections-types';
import { IntegrationsTable } from './zero-etl/IntegrationsTable';

const ZERO_ETL_DOCS = 'https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/zero-etl.html';
const TARGET_DOCS =
  'https://docs.aws.amazon.com/redshift/latest/mgmt/zero-etl-using.setting-up.html#zero-etl-setting-up.rs-data-warehouse';
const NEEDS_ATTENTION_STATUSES = new Set(['needs_attention', 'failed']);

function countOrDash(
  integrations: readonly Integration[] | undefined,
  test: (status: string) => boolean,
): string {
  return integrations
    ? String(integrations.filter((integration) => test(integration.status)).length)
    : EMPTY_VALUE;
}

function Overview({ integrations }: { integrations: readonly Integration[] | undefined }) {
  const items = [
    { label: 'Total', value: integrations ? String(integrations.length) : EMPTY_VALUE },
    { label: 'Active', value: countOrDash(integrations, (status) => status === 'active') },
    {
      label: 'Inactive',
      value: countOrDash(
        integrations,
        (status) => status !== 'active' && !NEEDS_ATTENTION_STATUSES.has(status),
      ),
    },
    {
      label: 'Needs attention',
      value: countOrDash(integrations, (status) => NEEDS_ATTENTION_STATUSES.has(status)),
    },
  ];
  return (
    <Container
      header={
        <Header variant="h2" description="Your account has the following integrations.">
          Zero-ETL integrations overview
        </Header>
      }
    >
      <ColumnLayout columns={4} variant="text-grid">
        {items.map((item) => (
          <div key={item.label}>
            <Box variant="awsui-key-label">{item.label}</Box>
            <Box variant="awsui-value-large">{item.value}</Box>
          </div>
        ))}
      </ColumnLayout>
    </Container>
  );
}

function Introduction({ onCreate }: { onCreate: () => void }) {
  const navigate = useNavigate();
  return (
    <ExpandableSection
      variant="container"
      headerText="What is a zero-ETL integration?"
      defaultExpanded
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Amazon RDS zero-ETL integrations make transactional data available in Amazon Redshift
          within seconds of it being written to a source database.
        </Box>
        <ColumnLayout columns={3}>
          <SpaceBetween size="s">
            <Box variant="h3">1: Prepare source database</Box>
            <Box variant="p">
              Specific parameter values must be set in the database parameter group that&apos;s
              associated with your source database. To check or update them, choose{' '}
              <b>Parameter groups</b>.
            </Box>
            <Link external href={ZERO_ETL_DOCS}>
              Learn more about required parameter values
            </Link>
            <Button onClick={() => navigate(rdsPaths.parameterGroups)}>Parameter groups</Button>
          </SpaceBetween>
          <SpaceBetween size="s">
            <Box variant="h3">2: Prepare target data warehouse</Box>
            <Box variant="p">
              You can create an integration with a Redshift target in the current AWS account or a
              different account. Your Redshift target must be encrypted and have the correct
              permissions and parameters set.
            </Box>
            <Link external href={TARGET_DOCS}>
              Learn more about configuring your target
            </Link>
          </SpaceBetween>
          <SpaceBetween size="s">
            <Box variant="h3">3: Create a zero-ETL integration</Box>
            <Box variant="p">
              To create a zero-ETL integration, specify a source database and a target Redshift data
              warehouse. Data that you add to the source database will be replicated into the
              Redshift data warehouse.
            </Box>
            <Box>
              <Button onClick={onCreate}>Create zero-ETL integration</Button>
            </Box>
          </SpaceBetween>
        </ColumnLayout>
      </SpaceBetween>
    </ExpandableSection>
  );
}

/** Zero-ETL integrations (captured). */
export function ZeroEtlPage() {
  const { data: integrations, isPending, isFetching, refetch } = useIntegrations();
  const navigate = useNavigate();
  const [isAlertVisible, setIsAlertVisible] = useState(true);
  const create = () => navigate(rdsPaths.createIntegration);
  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        info={<InfoLink topic="Zero-ETL integrations" />}
        actions={
          <Button
            iconName="refresh"
            ariaLabel="Refresh"
            loading={isFetching && !isPending}
            onClick={() => void refetch()}
          />
        }
      >
        Zero-ETL integrations
      </Header>
      {isAlertVisible && (
        <Alert
          type="info"
          dismissible
          onDismiss={() => setIsAlertVisible(false)}
          header="The zero-ETL integration requires the source database and the target data warehouse to be configured correctly."
        >
          Specific parameter values must be set for the source database and target data warehouse.
          In addition, the correct permissions must be set for the target data warehouse.{' '}
          <Link external href={ZERO_ETL_DOCS}>
            Learn more
          </Link>
        </Alert>
      )}
      <Introduction onCreate={create} />
      <Overview integrations={integrations} />
      <IntegrationsTable />
    </SpaceBetween>
  );
}
