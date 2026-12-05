import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION } from '../../../config';
import { rdsPaths } from '../rds-paths';
import { useDashboard } from './operations-queries';
import type { DashboardSummary } from './operations-types';
import { ServiceQuotasModal } from './ServiceQuotasModal';

const WELCOME_DESCRIPTION =
  'Amazon Relational Database Service (Amazon RDS) and Amazon Aurora are fully managed database services that simplify setup, operation, and scaling of relational databases in the cloud.';
// The console names Oracle, SQL Server and Db2 too, and restore from S3; Playground serves
// neither (docs/screens/rds.md "Scope")
const FULL_CONFIGURATION_DESCRIPTION =
  'Create a database with custom configurations and enable features you want across a variety of engines including Aurora (compatible with MySQL & PostgreSQL), MySQL, PostgreSQL and MariaDB.';
const REGION_DESCRIPTION = `Viewing data from US East (N. Virginia) (${DEFAULT_REGION}) Region.`;

/** The captured counters in their order, each a link to its list. */
const COUNTERS: ReadonlyArray<{
  key: keyof Omit<DashboardSummary, 'quotas'>;
  label: string;
  href: string;
}> = [
  { key: 'dbClusters', label: 'DB clusters', href: rdsPaths.databases },
  { key: 'dbInstances', label: 'DB instances', href: rdsPaths.databases },
  { key: 'snapshots', label: 'Snapshots', href: rdsPaths.snapshots },
  { key: 'recentEvents', label: 'Recent events', href: rdsPaths.events },
];

function WelcomeContainer() {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Welcome to Aurora and RDS" />}
          description={WELCOME_DESCRIPTION}
        >
          Welcome to Aurora and RDS
        </Header>
      }
    >
      {/* The console's other card, "Create with express configuration", is out of scope */}
      <ColumnLayout columns={2} variant="text-grid">
        <SpaceBetween size="m">
          <div>
            <Box variant="awsui-key-label">Create with full configuration</Box>
            <Box>{FULL_CONFIGURATION_DESCRIPTION}</Box>
          </div>
          <Button onClick={() => navigate(rdsPaths.createDatabase)}>Create</Button>
        </SpaceBetween>
      </ColumnLayout>
    </Container>
  );
}

function ServiceOverviewContainer() {
  const dashboard = useDashboard();
  const [isQuotasOpen, setIsQuotasOpen] = useState(false);

  let content = (
    <ColumnLayout columns={COUNTERS.length} variant="text-grid">
      {COUNTERS.map((counter) => (
        <SpaceBetween key={counter.key} size="xxs">
          <Box variant="strong">{counter.label}</Box>
          {dashboard.data ? (
            <RouterLink
              href={counter.href}
              fontSize="display-l"
              ariaLabel={`${counter.label}: ${dashboard.data[counter.key]}`}
            >
              {String(dashboard.data[counter.key])}
            </RouterLink>
          ) : (
            <Spinner />
          )}
        </SpaceBetween>
      ))}
    </ColumnLayout>
  );
  if (dashboard.error) {
    content = (
      <ResourceErrorAlert
        error={dashboard.error}
        resourceLabel="service overview"
        onRetry={() => void dashboard.refetch()}
      />
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={REGION_DESCRIPTION}
          actions={
            <Button disabled={!dashboard.data} onClick={() => setIsQuotasOpen(true)}>
              View service quota
            </Button>
          }
        >
          Service overview
        </Header>
      }
    >
      {content}
      {isQuotasOpen && dashboard.data && (
        <ServiceQuotasModal
          quotas={dashboard.data.quotas}
          onDismiss={() => setIsQuotasOpen(false)}
        />
      )}
    </Container>
  );
}

/**
 * The service's home page with the containers the emulator backs, in the captured layout: the
 * welcome container across the page, then the 8 + 4 column grid whose right column (costs,
 * documentation) is left out (docs/screens/rds-operations.md "Dashboard").
 */
export function DashboardPage() {
  return (
    <SpaceBetween size="l">
      <WelcomeContainer />
      <Grid gridDefinition={[{ colspan: { default: 12, s: 8 } }]}>
        <ServiceOverviewContainer />
      </Grid>
    </SpaceBetween>
  );
}
