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
  CAPACITY_MODE_POPOVERS,
  deletionProtectionPopover,
  ITEM_COUNT_POPOVER,
  PERIODIC_VALUE_POPOVER,
  ttlPopover,
  ValuePopover,
} from '../../components/ValuePopover';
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
import { TableAlarmsStatus } from './TableAlarmsStatus';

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

function countOf(count: number, singular: string): string {
  return `${count} ${count === 1 ? singular : `${singular}s`}`;
}

/** The console's "0 globals, 0 locals, 0 vectors", with the singular for one index. */
export function formatIndexCounts(table: TableDetail): string {
  const globalCount = table.indexes.filter((index) => index.kind === 'GSI').length;
  const localCount = table.indexes.length - globalCount;
  return [
    countOf(globalCount, 'global'),
    countOf(localCount, 'local'),
    countOf(table.vectorIndexes.length, 'vector'),
  ].join(', ');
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
              {
                label: 'Table class',
                value: (
                  <RouterLink href={dynamodbPaths.updateTableClass(table.name)}>
                    {formatTableClass(table.tableClass)}
                  </RouterLink>
                ),
              },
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
                value: (
                  <ValuePopover content={ttlPopover(table.ttl.status === 'ENABLED')}>
                    <StatusLabel display={getTtlStatusDisplay(table.ttl.status)} />
                  </ValuePopover>
                ),
              },
              {
                label: 'Encryption',
                value: (
                  <RouterLink href={dynamodbPaths.manageEncryption(table.name)}>
                    {formatEncryptionType(table)}
                  </RouterLink>
                ),
              },
              { label: 'Date created', value: formatDateTime(table.createdAt) },
              {
                label: 'Deletion protection',
                value: (
                  <ValuePopover content={deletionProtectionPopover(table.deletionProtection)}>
                    <StatusLabel display={getOnOffDisplay(table.deletionProtection)} />
                  </ValuePopover>
                ),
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
            {
              label: 'Capacity mode',
              value: (
                <ValuePopover content={CAPACITY_MODE_POPOVERS[table.billingMode]}>
                  {formatBillingMode(table.billingMode)}
                </ValuePopover>
              ),
            },
            {
              label: 'Table status',
              value: <StatusLabel display={getTableStatusDisplay(table.status)} />,
            },
            { label: 'Alarms', value: <TableAlarmsStatus tableName={table.name} /> },
            {
              label: 'Point-in-time recovery (PITR)',
              info: <InfoLink topic="Point-in-time recovery" />,
              value: <StatusLabel display={getOnOffDisplay(table.pointInTimeRecovery.enabled)} />,
            },
            {
              label: 'Item count',
              value: (
                <ValuePopover content={ITEM_COUNT_POPOVER}>{formatCount(itemCount)}</ValuePopover>
              ),
            },
            {
              label: 'Table size',
              value: (
                <ValuePopover content={PERIODIC_VALUE_POPOVER}>
                  {formatSize(table.sizeBytes)}
                </ValuePopover>
              ),
            },
            {
              label: 'Average item size',
              value: (
                <ValuePopover content={PERIODIC_VALUE_POPOVER}>
                  {formatAverageItemSize(table.sizeBytes, table.itemCount)}
                </ValuePopover>
              ),
            },
            {
              label: 'Resource-based policy',
              info: <InfoLink topic="Resource-based policy" />,
              value: (
                <RouterLink href={dynamodbPaths.table(table.name, 'permissions')}>
                  <StatusLabel
                    display={
                      table.hasResourcePolicy
                        ? { type: 'success', text: 'Active' }
                        : { type: 'stopped', text: 'Not active' }
                    }
                  />
                </RouterLink>
              ),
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
