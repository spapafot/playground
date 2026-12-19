import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { DateTimeField } from '../../../../components/DateTimeField';
import {
  fromIso,
  isDateTimeComplete,
  utcToIso,
  type DateTimeValue,
} from '../../../../components/date-time-value';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { dynamodbApi } from '../../dynamodb-api';
import { formatKeyShort } from '../../dynamodb-format';
import type { Item, TableDetail } from '../../dynamodb-types';
import { formatCellValue } from '../../explore/item-display';

/** The preview shows a sample, as the console's does, not every expired item. */
const PREVIEW_ITEM_LIMIT = 25;
const MS_PER_SECOND = 1000;

interface ExpiringItem {
  key: string;
  expiresAt: string;
}

function toExpiringItem(item: Item, table: TableDetail, attributeName: string): ExpiringItem {
  const keyNames = [table.partitionKey.name, table.sortKey?.name].filter(
    (name): name is string => name !== undefined,
  );
  const ttlValue = item[attributeName];
  const seconds = ttlValue && 'N' in ttlValue ? Number(ttlValue.N) : NaN;
  return {
    key: keyNames.map((name) => formatCellValue(item[name])).join(', '),
    expiresAt: Number.isFinite(seconds)
      ? formatDateTime(new Date(seconds * MS_PER_SECOND).toISOString())
      : EMPTY_VALUE,
  };
}

function formatKeyNames(table: TableDetail): string {
  return table.sortKey
    ? `${formatKeyShort(table.partitionKey)}, ${formatKeyShort(table.sortKey)}`
    : formatKeyShort(table.partitionKey);
}

interface TtlPreviewModalProps {
  table: TableDetail;
  onDismiss: () => void;
}

/**
 * Built without a capture: lists sample items whose TTL attribute (epoch seconds) is before the
 * simulated time, that is the items TTL would delete by then.
 */
export function TtlPreviewModal({ table, onDismiss }: TtlPreviewModalProps) {
  const [attributeName, setAttributeName] = useState(table.ttl.attributeName ?? '');
  const [simulatedTime, setSimulatedTime] = useState<DateTimeValue>(() =>
    fromIso(new Date().toISOString()),
  );
  const [hasRun, setHasRun] = useState(false);
  const preview = useMutation<ExpiringItem[], ApiError, { attribute: string; seconds: number }>({
    mutationFn: async ({ attribute, seconds }) => {
      const page = await dynamodbApi.scan(table.name, {
        filters: [{ attributeName: attribute, condition: 'LT', type: 'N', value: String(seconds) }],
        limit: PREVIEW_ITEM_LIMIT,
      });
      return page.items.map((item) => toExpiringItem(item, table, attribute));
    },
  });
  const attributeError =
    hasRun && !attributeName.trim() ? 'Enter a TTL attribute name.' : undefined;
  const timeError =
    hasRun && !isDateTimeComplete(simulatedTime) ? 'Enter a date and a time.' : undefined;

  function run(): void {
    setHasRun(true);
    if (!attributeName.trim() || !isDateTimeComplete(simulatedTime)) {
      return;
    }
    const seconds = Math.floor(new Date(utcToIso(simulatedTime)).getTime() / MS_PER_SECOND);
    preview.mutate({ attribute: attributeName.trim(), seconds });
  }

  return (
    <Modal
      visible
      size="large"
      header="Preview Time to Live (TTL)"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <Button variant="primary" loading={preview.isPending} onClick={run}>
              Run preview
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          See which items TTL would delete by a date and time. The TTL attribute must hold the
          expiry time in epoch seconds.
        </Box>
        <FormField label="TTL attribute name" errorText={attributeError}>
          <Input
            value={attributeName}
            placeholder="Enter attribute name"
            ariaLabel="TTL attribute name"
            onChange={({ detail }) => setAttributeName(detail.value)}
          />
        </FormField>
        <DateTimeField
          label="Simulated date and time"
          value={simulatedTime}
          constraintText="In UTC."
          errorText={timeError}
          onChange={setSimulatedTime}
        />
        {preview.error && (
          <ResourceErrorAlert error={preview.error} resourceLabel="items" onRetry={run} />
        )}
        {preview.data && (
          <Table
            variant="embedded"
            items={preview.data}
            trackBy="key"
            header={
              <Box variant="h3">
                Items expired by then ({preview.data.length}
                {preview.data.length === PREVIEW_ITEM_LIMIT ? '+' : ''})
              </Box>
            }
            columnDefinitions={[
              {
                id: 'key',
                header: `Key (${formatKeyNames(table)})`,
                cell: (item) => item.key,
                isRowHeader: true,
              },
              { id: 'expires', header: 'Expires', cell: (item) => item.expiresAt },
            ]}
            empty={<Box textAlign="center">No items would be expired by then.</Box>}
          />
        )}
      </SpaceBetween>
    </Modal>
  );
}
