import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { useFollowLink } from '../../../components/RouterLink';
import { ALARM_STATE_DISPLAY, ALARM_STATES } from '../../cloudwatch/alarms/alarm-format';
import { useAlarms } from '../../cloudwatch/alarms/alarms-queries';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { useBackups } from '../backups/backups-queries';
import { useBulkOperations } from '../bulk-operations/bulk-operations-queries';
import { dynamodbPaths } from '../dynamodb-paths';
import { useTables } from '../dynamodb-queries';
import { useExports } from '../exports/exports-queries';
import { useImports } from '../imports/imports-queries';
import { DYNAMODB_NAMESPACE } from '../tables/table-detail/TableAlarmsStatus';

const RESOURCE_COUNT_COLUMNS = 5;
const RESOURCE_COUNT_MIN_WIDTH_PX = 140;

function countText(query: UseQueryResult<unknown[], ApiError>): string {
  if (query.isPending) {
    return '-';
  }
  return query.error ? 'Unavailable' : String(query.data.length);
}

function ResourceCount({
  label,
  href,
  query,
}: {
  label: string;
  href: string;
  query: UseQueryResult<unknown[], ApiError>;
}) {
  const followLink = useFollowLink();
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Link
        variant="awsui-value-large"
        href={href}
        onFollow={followLink}
        ariaLabel={`${label}: ${countText(query)}`}
      >
        {countText(query)}
      </Link>
    </div>
  );
}

function ResourcesContainer() {
  const tables = useTables();
  const backups = useBackups();
  const exports = useExports();
  const imports = useImports();
  const bulkOperations = useBulkOperations();
  return (
    <Container
      header={
        <Header variant="h2" description="The DynamoDB resources in this Region.">
          Resources
        </Header>
      }
    >
      {/* Fixed column counts stop at 4, so five counts share the width through a minimum */}
      <ColumnLayout
        columns={RESOURCE_COUNT_COLUMNS}
        minColumnWidth={RESOURCE_COUNT_MIN_WIDTH_PX}
        variant="text-grid"
      >
        <ResourceCount label="Tables" href={dynamodbPaths.tables} query={tables} />
        <ResourceCount label="Backups" href={dynamodbPaths.backups} query={backups} />
        <ResourceCount label="Exports to S3" href={dynamodbPaths.exports} query={exports} />
        <ResourceCount label="Imports from S3" href={dynamodbPaths.imports} query={imports} />
        <ResourceCount
          label="Bulk operations"
          href={dynamodbPaths.bulkOperations}
          query={bulkOperations}
        />
      </ColumnLayout>
    </Container>
  );
}

function AlarmsContainer() {
  const followLink = useFollowLink();
  const alarms = useAlarms();
  const dynamodbAlarms = (alarms.data ?? []).filter(
    (alarm) => alarm.namespace === DYNAMODB_NAMESPACE,
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Alarms" />}
          description="CloudWatch alarms on DynamoDB metrics."
          actions={
            <Button href={cloudwatchPaths.alarms} onFollow={followLink}>
              View alarms
            </Button>
          }
        >
          Alarms
        </Header>
      }
    >
      {alarms.error ? (
        <StatusIndicator type="error">The alarms couldn&apos;t be loaded.</StatusIndicator>
      ) : (
        <ColumnLayout columns={3} variant="text-grid">
          {ALARM_STATES.map((state) => {
            const display = ALARM_STATE_DISPLAY[state];
            const count = alarms.isPending
              ? '-'
              : String(dynamodbAlarms.filter((alarm) => alarm.state === state).length);
            return (
              <div key={state}>
                <Box variant="awsui-key-label">
                  <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>
                </Box>
                <Box variant="awsui-value-large">{count}</Box>
              </div>
            );
          })}
        </ColumnLayout>
      )}
    </Container>
  );
}

function CreateResourcesContainer() {
  const followLink = useFollowLink();
  return (
    <Container
      header={
        <Header variant="h2" description="Create a table, or a table filled with data from S3.">
          Create resources
        </Header>
      }
    >
      <SpaceBetween direction="horizontal" size="xs">
        <Button variant="primary" href={dynamodbPaths.createTable} onFollow={followLink}>
          Create table
        </Button>
        <Button href={dynamodbPaths.importTable} onFollow={followLink}>
          Import from S3
        </Button>
      </SpaceBetween>
    </Container>
  );
}

/** Built without a capture: counts, alarms and shortcuts for DynamoDB in this Region. */
export function DashboardPage() {
  return (
    <ContentLayout header={<Header variant="h1">Dashboard</Header>}>
      <SpaceBetween size="l">
        <ResourcesContainer />
        <AlarmsContainer />
        <CreateResourcesContainer />
      </SpaceBetween>
    </ContentLayout>
  );
}
