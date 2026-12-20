import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { isNotFound } from '../../../../api/client';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatStoredBytes } from '../logs-format';
import { parseCsv } from './lookup-table-csv';
import type { LookupTable } from './lookup-tables-api';
import { useLookupTable } from './lookup-tables-queries';

/** The records the dialog shows; the rest stay in the CSV content. */
const MAX_PREVIEW_RECORDS = 100;

interface PreviewRecord {
  index: number;
  values: string[];
}

function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <div>{children}</div>
    </div>
  );
}

function RecordsTable({ table }: { table: LookupTable }) {
  const parsed = parseCsv(table.tableBody);
  const [header = [], ...records] = 'rows' in parsed ? parsed.rows : [];
  const shown = records.slice(0, MAX_PREVIEW_RECORDS);
  const columns: TableProps.ColumnDefinition<PreviewRecord>[] = header.map(
    (column, columnIndex) => ({
      id: String(columnIndex),
      header: column || EMPTY_VALUE,
      cell: (record) => record.values[columnIndex] || EMPTY_VALUE,
    }),
  );
  return (
    <Table
      items={shown.map((values, index) => ({ index, values }))}
      trackBy="index"
      variant="embedded"
      contentDensity="compact"
      wrapLines
      ariaLabels={{ tableLabel: 'Records' }}
      header={
        <Box variant="h3">
          Records ({records.length}){' '}
          {records.length > shown.length && (
            <Box variant="span" color="text-body-secondary" fontSize="body-s">
              Showing the first {MAX_PREVIEW_RECORDS}.
            </Box>
          )}
        </Box>
      }
      columnDefinitions={columns}
      empty={<Box color="text-body-secondary">The table has a header row and no records.</Box>}
    />
  );
}

interface LookupTableModalProps {
  name: string;
  onEdit: () => void;
  onDismiss: () => void;
}

/** One lookup table (built without a capture): its details and records. */
export function LookupTableModal({ name, onEdit, onDismiss }: LookupTableModalProps) {
  const { data: table, error, refetch } = useLookupTable(name);

  function renderContent() {
    if (error && isNotFound(error)) {
      return <Box variant="p">The lookup table {name} does not exist.</Box>;
    }
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="lookup table"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!table) return <LoadingState text="Loading lookup table" />;
    return (
      <SpaceBetween size="l">
        <ColumnLayout columns={3} variant="text-grid">
          <KeyValue label="ARN">
            <CopyableValue label="ARN" value={table.arn} />
          </KeyValue>
          <KeyValue label="Description">{table.description || EMPTY_VALUE}</KeyValue>
          <KeyValue label="Columns">{table.fields.join(', ') || EMPTY_VALUE}</KeyValue>
          <KeyValue label="Records">{table.recordCount}</KeyValue>
          <KeyValue label="Size">{formatStoredBytes(table.sizeBytes)}</KeyValue>
          <KeyValue label="Last updated">{formatDateTime(table.lastUpdatedTime)}</KeyValue>
        </ColumnLayout>
        <RecordsTable table={table} />
      </SpaceBetween>
    );
  }

  return (
    <Modal
      visible
      size="max"
      header={name}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <Button disabled={!table} onClick={onEdit}>
              Edit
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {renderContent()}
    </Modal>
  );
}
