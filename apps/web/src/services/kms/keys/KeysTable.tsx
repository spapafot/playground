import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState, type ReactNode } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { RouterLink } from '../../../components/RouterLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { formatKeyState, formatKeyType, formatKeyUsage } from '../kms-format';
import { kmsPaths } from '../kms-paths';
import { useKeys } from '../kms-queries';
import type { KeyManager, KeySummary } from '../kms-types';

const KEY_SPEC_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/symm-asymm-choose-key-spec.html';
const FILTERING_PLACEHOLDER = 'Filter keys by properties or tags';
const PAGINATION_LABELS = {
  nextPageLabel: 'Next Page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

/** A key with its columns as text, so the property filter can match them. */
interface KeyRow {
  key: KeySummary;
  keyId: string;
  aliases: string;
  status: string;
  keyType: string;
  keySpec: string;
  keyUsage: string;
}

function toRow(key: KeySummary): KeyRow {
  return {
    key,
    keyId: key.keyId,
    aliases: key.aliases.join(', '),
    status: formatKeyState(key.keyState),
    keyType: formatKeyType(key.keySpec),
    keySpec: key.keySpec,
    keyUsage: formatKeyUsage(key.keyUsage),
  };
}

// Free text searches only the properties that offer its ":" (contains) operator
const FILTERING_OPERATORS = ['=', '!=', ':', '!:'];

function filteringProperty(key: keyof KeyRow, propertyLabel: string, groupValuesLabel: string) {
  return { key, propertyLabel, groupValuesLabel, operators: FILTERING_OPERATORS };
}

const ALIAS_PROPERTY = filteringProperty('aliases', 'Aliases', 'Aliases');
const KEY_ID_PROPERTY = filteringProperty('keyId', 'Key ID', 'Key IDs');
const STATUS_PROPERTY = filteringProperty('status', 'Status', 'Statuses');
const CUSTOMER_FILTERING_PROPERTIES = [
  ALIAS_PROPERTY,
  KEY_ID_PROPERTY,
  STATUS_PROPERTY,
  filteringProperty('keyType', 'Key type', 'Key types'),
  filteringProperty('keySpec', 'Key spec', 'Key specs'),
  filteringProperty('keyUsage', 'Key usage', 'Key usages'),
];
const AWS_FILTERING_PROPERTIES = [ALIAS_PROPERTY, KEY_ID_PROPERTY, STATUS_PROPERTY];

function aliasesCell(row: KeyRow): ReactNode {
  const href = kmsPaths.key(row.keyId, row.key.keyManager);
  if (row.key.aliases.length === 0) return '-';
  return (
    <SpaceBetween direction="vertical" size="xxxs">
      {row.key.aliases.map((alias) => (
        <RouterLink key={alias} href={href}>
          {alias}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

function keyIdCell(row: KeyRow): ReactNode {
  // Without an alias the key ID is the only way to the key page
  const label =
    row.key.aliases.length === 0 ? (
      <RouterLink href={kmsPaths.key(row.keyId, row.key.keyManager)}>{row.keyId}</RouterLink>
    ) : (
      row.keyId
    );
  return (
    <CopyableValue label={`key ID ${row.keyId}`} value={row.keyId}>
      {label}
    </CopyableValue>
  );
}

/** By alias, with keys that have none after the named ones, then by key ID. */
function compareByAliases(left: KeyRow, right: KeyRow): number {
  if (!left.aliases !== !right.aliases) return left.aliases ? -1 : 1;
  return left.aliases.localeCompare(right.aliases) || left.keyId.localeCompare(right.keyId);
}

const ALIASES_COLUMN: TableProps.ColumnDefinition<KeyRow> = {
  id: 'aliases',
  header: 'Aliases',
  cell: aliasesCell,
  sortingComparator: compareByAliases,
  isRowHeader: true,
  width: 180,
};
const KEY_ID_COLUMN: TableProps.ColumnDefinition<KeyRow> = {
  id: 'keyId',
  header: 'Key ID',
  cell: keyIdCell,
  sortingField: 'keyId',
  // Every column is as wide as its content: the table fits a 1440px window with the side navigation
  // closed, and scrolls sideways when it is open
  width: 370,
};
const STATUS_COLUMN: TableProps.ColumnDefinition<KeyRow> = {
  id: 'status',
  header: 'Status',
  cell: (row) => row.status,
  sortingField: 'status',
  width: 170,
};

const CUSTOMER_COLUMNS: TableProps.ColumnDefinition<KeyRow>[] = [
  ALIASES_COLUMN,
  KEY_ID_COLUMN,
  STATUS_COLUMN,
  {
    id: 'keyType',
    header: 'Key type',
    cell: (row) => row.keyType,
    sortingField: 'keyType',
    width: 120,
  },
  {
    id: 'keySpec',
    header: (
      <SpaceBetween direction="horizontal" size="xxs">
        <span>Key spec</span>
        <Link
          variant="info"
          external
          href={KEY_SPEC_HELP_URL}
          ariaLabel="Information about key spec types, opens in a new tab"
        >
          Info
        </Link>
      </SpaceBetween>
    ),
    cell: (row) => row.keySpec || '-',
    sortingField: 'keySpec',
    width: 200,
  },
  {
    id: 'keyUsage',
    header: 'Key usage',
    cell: (row) => row.keyUsage,
    sortingField: 'keyUsage',
    width: 190,
  },
];
const AWS_COLUMNS: TableProps.ColumnDefinition<KeyRow>[] = [
  ALIASES_COLUMN,
  KEY_ID_COLUMN,
  STATUS_COLUMN,
];

interface KeysTableProps {
  manager: KeyManager;
  title: string;
  /** Header actions after the refresh button; they get the selected keys. */
  actions?: (selectedKeys: KeySummary[]) => ReactNode;
}

/** The customer managed and AWS managed key lists: the same table with the captured columns. */
export function KeysTable({ manager, title, actions }: KeysTableProps) {
  const { data: keys, error, isPending, isFetching, refetch } = useKeys(manager);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rows = useMemo(() => (keys ?? []).map(toRow), [keys]);
  const isCustomerList = manager === 'CUSTOMER';

  const { items, collectionProps, propertyFilterProps, paginationProps } = useEc2Collection(rows, {
    filteringProperties: isCustomerList ? CUSTOMER_FILTERING_PROPERTIES : AWS_FILTERING_PROPERTIES,
    filteringPlaceholder: FILTERING_PLACEHOLDER,
    // Captured on the empty customer managed key list
    empty: (
      <Box textAlign="center" color="inherit">
        <b>Empty Resources</b>
        <Box variant="p" color="inherit">
          No resources to display
        </Box>
      </Box>
    ),
    trackBy: 'keyId',
    pageSize,
    defaultSorting: { sortingColumn: ALIASES_COLUMN },
  });
  // The selection keeps the rows as they were when they were selected
  const selectedIds = new Set((collectionProps.selectedItems ?? []).map((row) => row.keyId));
  const selectedKeys = rows.filter((row) => selectedIds.has(row.keyId)).map((row) => row.key);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="keys" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={isCustomerList ? CUSTOMER_COLUMNS : AWS_COLUMNS}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType={isCustomerList ? 'multi' : undefined}
        trackBy="keyId"
        loading={isPending}
        loadingText="Loading keys"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Key selection',
          allItemsSelectionLabel: ({ selectedItems }) =>
            `${selectedItems.length} ${selectedItems.length === 1 ? 'key' : 'keys'} selected`,
          itemSelectionLabel: (_selection, row) => `Select ${row.aliases || row.keyId}`,
          tableLabel: title,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={
              isCustomerList && selectedKeys.length > 0
                ? `(${selectedKeys.length}/${rows.length})`
                : `(${rows.length})`
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh keys"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                {actions?.(selectedKeys)}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={<PropertyFilter {...propertyFilterProps} />}
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="keys"
            onPageSizeChange={setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}
