import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState, type ReactElement } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { ROUTING_POLICY_LABELS } from '../route53-format';
import { useRecords } from '../route53-queries';
import { RECORD_TYPES } from '../route53-types';
import { useRecordProtections } from '../zone-features-queries';
import { ProtectionStatus } from './ProtectionStatus';
import { compareRows, type RecordRow, textOrDash, toRecordRows } from './record-rows';
import './records-table.css';

const FILTERING_PLACEHOLDER = 'Filter records by property or value';
const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Record name', groupValuesLabel: 'Record names' },
  { key: 'type', propertyLabel: 'Type', groupValuesLabel: 'Types' },
  { key: 'policy', propertyLabel: 'Routing policy', groupValuesLabel: 'Routing policies' },
  { key: 'differentiator', propertyLabel: 'Differentiator', groupValuesLabel: 'Differentiators' },
  { key: 'alias', propertyLabel: 'Alias', groupValuesLabel: 'Alias values' },
  { key: 'target', propertyLabel: 'Value/Route traffic to', groupValuesLabel: 'Values' },
  { key: 'ttl', propertyLabel: 'TTL (seconds)', groupValuesLabel: 'TTL values' },
  { key: 'healthCheckId', propertyLabel: 'Health check ID', groupValuesLabel: 'Health check IDs' },
  { key: 'recordId', propertyLabel: 'Record ID', groupValuesLabel: 'Record IDs' },
  { key: 'protection', propertyLabel: 'Record protection', groupValuesLabel: 'Protection values' },
];

/** Until the user sorts, the rows stand in the order of Route 53: the records of the zone first. */
const COLUMNS: TableProps.ColumnDefinition<RecordRow>[] = [
  {
    id: 'name',
    header: 'Record name',
    cell: (row) => row.name,
    sortingComparator: compareRows,
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: (row) => row.type, sortingField: 'type' },
  { id: 'policy', header: 'Routing policy', cell: (row) => row.policy, sortingField: 'policy' },
  {
    id: 'differentiator',
    header: 'Differentiator',
    cell: (row) => textOrDash(row.differentiator),
    sortingField: 'differentiator',
  },
  { id: 'alias', header: 'Alias', cell: (row) => row.alias, sortingField: 'alias' },
  {
    id: 'target',
    header: 'Value/Route traffic to',
    cell: (row) => (
      <div className="pg-r53-record-value pg-r53-record-value-cell">{textOrDash(row.target)}</div>
    ),
    sortingField: 'target',
    minWidth: 220,
  },
  {
    id: 'ttl',
    header: 'TTL (seconds)',
    cell: (row) => textOrDash(row.ttl),
    sortingComparator: (left, right) => (left.record.ttl ?? -1) - (right.record.ttl ?? -1),
  },
  {
    id: 'healthCheckId',
    header: 'Health check ID',
    cell: (row) => textOrDash(row.healthCheckId),
    sortingField: 'healthCheckId',
  },
  {
    id: 'evaluateTargetHealth',
    header: 'Evaluate target health',
    cell: (row) => textOrDash(row.evaluateTargetHealth),
    sortingField: 'evaluateTargetHealth',
  },
  {
    id: 'recordId',
    header: 'Record ID',
    cell: (row) => textOrDash(row.recordId),
    sortingField: 'recordId',
  },
  {
    id: 'protection',
    header: 'Record protection',
    cell: (row) => <ProtectionStatus row={row} />,
    sortingField: 'protection',
  },
];

const ANY: SelectProps.Option = { value: '', label: 'Any' };

interface QuickFilterProps {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}

function QuickFilter({ label, value, options, onChange }: QuickFilterProps) {
  return (
    <Select
      inlineLabelText={value ? label : undefined}
      ariaLabel={`Filter by ${label.toLowerCase()}`}
      placeholder={label}
      options={[ANY, ...options.map((option) => ({ value: option, label: option }))]}
      selectedOption={value ? { value, label: value } : null}
      onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      expandToViewport
    />
  );
}

export interface RecordsSelection {
  selectedRows: RecordRow[];
  selectRows: (rows: RecordRow[]) => void;
}

interface RecordsTableProps {
  zoneId: string;
  title: string;
  /** The buttons after Refresh, each with a key. */
  actions?: ReactElement[];
  /** Without it the rows can't be selected. */
  selection?: RecordsSelection;
}

/** The records of a zone: on its page, and below the form that creates more. */
export function RecordsTable({ zoneId, title, actions, selection }: RecordsTableProps) {
  const records = useRecords(zoneId);
  const protections = useRecordProtections(zoneId);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [quickFilters, setQuickFilters] = useState({ type: '', policy: '', alias: '' });
  const rows = useMemo(
    () => toRecordRows(records.data ?? [], protections.data),
    [records.data, protections.data],
  );
  const shownRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          (!quickFilters.type || row.type === quickFilters.type) &&
          (!quickFilters.policy || row.policy === quickFilters.policy) &&
          (!quickFilters.alias || row.alias === quickFilters.alias),
      ),
    [rows, quickFilters],
  );
  const hasQuickFilter = Object.values(quickFilters).some(Boolean);
  const {
    items,
    actions: collection,
    collectionProps,
    propertyFilterProps,
    paginationProps,
  } = useEc2Collection(shownRows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: FILTERING_PLACEHOLDER,
    empty: hasQuickFilter ? (
      <EmptyState title="No matches" description="We can't find a match." />
    ) : (
      <EmptyState title="No records" description="There are no records in this hosted zone." />
    ),
    trackBy: 'key',
    pageSize,
  });
  // The page owns the selection. It holds the current rows, not those of the moment of the click
  const selectedKeys = new Set(selection?.selectedRows.map((row) => row.key));
  const selectedItems = rows.filter((row) => selectedKeys.has(row.key));
  const total = rows.length;

  function changeQuickFilter(name: keyof typeof quickFilters) {
    return (value: string) => {
      setQuickFilters((current) => ({ ...current, [name]: value }));
      collection.setCurrentPage(1);
    };
  }

  return (
    <SpaceBetween size="m">
      {records.error && (
        <ResourceErrorAlert
          error={records.error}
          resourceLabel="records"
          onRetry={() => void records.refetch()}
        />
      )}
      {protections.error && (
        <ResourceErrorAlert
          error={protections.error}
          resourceLabel="record protections"
          onRetry={() => void protections.refetch()}
        />
      )}
      <div className={selection ? 'pg-r53-records-with-panel' : undefined}>
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={COLUMNS}
          selectionType={selection ? 'multi' : undefined}
          selectedItems={selection ? selectedItems : undefined}
          onSelectionChange={({ detail }) => selection?.selectRows(detail.selectedItems)}
          trackBy="key"
          loading={records.isPending}
          loadingText="Loading records"
          ariaLabels={{
            tableLabel: title,
            selectionGroupLabel: 'Record selection',
            allItemsSelectionLabel: () => 'Select all records',
            itemSelectionLabel: (_selection, row) =>
              `Select ${row.type} record ${row.name}${row.recordId ? ` (${row.recordId})` : ''}`,
          }}
          header={
            <Header
              counter={
                selectedItems.length > 0 ? `(${selectedItems.length}/${total})` : `(${total})`
              }
              info={<InfoLink topic="Records" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh records"
                    loading={records.isFetching && !records.isPending}
                    onClick={() => {
                      void records.refetch();
                      void protections.refetch();
                    }}
                  />
                  {actions}
                </SpaceBetween>
              }
            >
              {title}
            </Header>
          }
          filter={
            <div className="pg-r53-record-filters">
              <PropertyFilter {...propertyFilterProps} />
              <QuickFilter
                label="Type"
                value={quickFilters.type}
                options={RECORD_TYPES}
                onChange={changeQuickFilter('type')}
              />
              <QuickFilter
                label="Routing policy"
                value={quickFilters.policy}
                options={Object.values(ROUTING_POLICY_LABELS)}
                onChange={changeQuickFilter('policy')}
              />
              <QuickFilter
                label="Alias"
                value={quickFilters.alias}
                options={['Yes', 'No']}
                onChange={changeQuickFilter('alias')}
              />
            </div>
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="records"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </div>
    </SpaceBetween>
  );
}
