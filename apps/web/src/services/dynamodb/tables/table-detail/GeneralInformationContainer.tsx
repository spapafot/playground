import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { RouterLink } from '../../../../components/RouterLink';
import { useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { StatusLabel } from '../../components/LastUpdated';
import {
  formatBillingMode,
  formatCount,
  formatKeyLong,
  formatSize,
  formatTableClass,
  getOnOffDisplay,
  getTableStatusDisplay,
  getTtlStatusDisplay,
} from '../../dynamodb-format';
import { dynamodbPaths } from '../../dynamodb-paths';
import { useCountItems } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';

const GRID_COLUMNS = 4;

const ENCRYPTION_TYPE_LABELS: Record<TableDetail['encryption']['type'], string> = {
  AWS_OWNED: 'AWS-owned key',
  AWS_MANAGED: 'AWS managed key',
  CUSTOMER_MANAGED: 'Customer managed key',
};

export function formatEncryptionType(table: TableDetail): string {
  return ENCRYPTION_TYPE_LABELS[table.encryption.type];
}

function formatAverageItemSize(sizeBytes: number, itemCount: number): string {
  return itemCount > 0 ? formatSize(Math.round(sizeBytes / itemCount)) : formatSize(0);
}

function formatIndexCounts(table: TableDetail): string {
  const globalCount = table.indexes.filter((index) => index.kind === 'GSI').length;
  const localCount = table.indexes.length - globalCount;
  return `${globalCount} globals, ${localCount} locals`;
}

export function GeneralInformationContainer({ table }: { table: TableDetail }) {
  const reportError = useReportError();
  const countItems = useCountItems(table.name);
  // The table's own item count is refreshed only periodically; a live count replaces it here
  const [liveItemCount, setLiveItemCount] = useState<number | null>(null);
  const itemCount = liveItemCount ?? table.itemCount;

  function getLiveItemCount(): void {
    countItems.mutate(undefined, {
      onSuccess: setLiveItemCount,
      onError: (error) => reportError(error, 'Failed to get the live item count'),
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="General information" />}
          actions={
            <Button loading={countItems.isPending} onClick={getLiveItemCount}>
              Get live item count
            </Button>
          }
        >
          General information
        </Header>
      }
      footer={
        <ExpandableSection headerText="Additional info" variant="footer">
          <KeyValuePairs
            columns={GRID_COLUMNS}
            items={[
              { label: 'Table class', value: formatTableClass(table.tableClass) },
              {
                label: 'Indexes',
                value: (
                  <RouterLink href={dynamodbPaths.table(table.name, 'indexes')}>
                    {formatIndexCounts(table)}
                  </RouterLink>
                ),
              },
              {
                label: 'DynamoDB stream',
                value: <StatusLabel display={getOnOffDisplay(table.stream.enabled)} />,
              },
              {
                label: 'Time to Live (TTL)',
                info: <InfoLink topic="Time to Live (TTL)" />,
                value: <StatusLabel display={getTtlStatusDisplay(table.ttl.status)} />,
              },
              { label: 'Encryption', value: formatEncryptionType(table) },
              { label: 'Date created', value: formatDateTime(table.createdAt) },
              {
                label: 'Deletion protection',
                value: <StatusLabel display={getOnOffDisplay(table.deletionProtection)} />,
              },
            ]}
          />
        </ExpandableSection>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={GRID_COLUMNS}
          items={[
            { label: 'Partition key', value: formatKeyLong(table.partitionKey) },
            { label: 'Sort key', value: formatKeyLong(table.sortKey) },
            { label: 'Capacity mode', value: formatBillingMode(table.billingMode) },
            {
              label: 'Table status',
              value: <StatusLabel display={getTableStatusDisplay(table.status)} />,
            },
            { label: 'Item count', value: formatCount(itemCount) },
            { label: 'Table size', value: formatSize(table.sizeBytes) },
            {
              label: 'Average item size',
              value: formatAverageItemSize(table.sizeBytes, table.itemCount),
            },
          ]}
        />
        <KeyValuePairs
          columns={1}
          items={[
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="ARN" value={table.arn} />,
            },
          ]}
        />
      </SpaceBetween>
    </Container>
  );
}
