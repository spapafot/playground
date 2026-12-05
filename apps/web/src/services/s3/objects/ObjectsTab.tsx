import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ObjectNameCell } from '../components/ObjectNameCell';
import {
  compareObjectNames,
  formatBytes,
  formatObjectType,
  formatStorageClass,
  toObjectRows,
} from '../s3-format';
import { s3Paths } from '../s3-paths';
import { useObjectListing } from '../s3-queries';
import type { ObjectRow } from '../s3-types';
import { ObjectsTableActions } from './ObjectsTableActions';
import {
  DEFAULT_OBJECTS_PREFERENCES,
  ObjectsTablePreferences,
  type ObjectsPreferences,
} from './ObjectsTablePreferences';

const OBJECTS_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingObjects.html';
const FOLDER_TYPE = 'Folder';
/** Sorts folders, which have no size or date, before every file. */
const FOLDER_SORT_VALUE = -1;

function formatRowType(row: ObjectRow): string {
  return row.kind === 'folder' ? FOLDER_TYPE : formatObjectType(row.key);
}

function getRowSize(row: ObjectRow): number {
  return row.kind === 'folder' ? FOLDER_SORT_VALUE : row.size;
}

function getRowTimestamp(row: ObjectRow): number {
  if (row.kind === 'folder' || !row.lastModified) {
    return FOLDER_SORT_VALUE;
  }
  return new Date(row.lastModified).getTime();
}

function formatRowStorageClass(row: ObjectRow): string {
  return row.kind === 'folder' ? EMPTY_VALUE : formatStorageClass(row.storageClass);
}

const NAME_COLUMN_ID = 'name';

function buildColumnDefinitions(bucketName: string): TableProps.ColumnDefinition<ObjectRow>[] {
  return [
    {
      id: NAME_COLUMN_ID,
      header: 'Name',
      cell: (row) => <ObjectNameCell bucketName={bucketName} row={row} />,
      sortingField: NAME_COLUMN_ID,
      sortingComparator: compareObjectNames,
      isRowHeader: true,
    },
    {
      id: 'type',
      header: 'Type',
      cell: formatRowType,
      sortingComparator: (first, second) =>
        formatRowType(first).localeCompare(formatRowType(second)),
    },
    {
      id: 'lastModified',
      header: 'Last modified',
      cell: (row) => (row.kind === 'folder' ? EMPTY_VALUE : formatDateTime(row.lastModified)),
      sortingComparator: (first, second) => getRowTimestamp(first) - getRowTimestamp(second),
    },
    {
      id: 'size',
      header: 'Size',
      cell: (row) => (row.kind === 'folder' ? EMPTY_VALUE : formatBytes(row.size)),
      sortingComparator: (first, second) => getRowSize(first) - getRowSize(second),
    },
    {
      id: 'storageClass',
      header: 'Storage class',
      cell: formatRowStorageClass,
      sortingComparator: (first, second) =>
        formatRowStorageClass(first).localeCompare(formatRowStorageClass(second)),
    },
  ];
}

/** S3 prefixes are case-sensitive, so the filter is too. */
function matchesNamePrefix(row: ObjectRow, filteringText: string): boolean {
  return row.name.startsWith(filteringText);
}

function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

interface ObjectsTabProps {
  bucketName: string;
  /** Folder to list; empty for the bucket root. */
  prefix: string;
}

function ObjectsTable({ bucketName, prefix }: ObjectsTabProps) {
  const navigate = useNavigate();
  const {
    data: listing,
    error,
    isPending,
    isFetching,
    refetch,
  } = useObjectListing(bucketName, prefix);
  const [preferences, setPreferences] = useState<ObjectsPreferences>(DEFAULT_OBJECTS_PREFERENCES);
  const rows = useMemo(() => (listing ? toObjectRows(listing, prefix) : []), [listing, prefix]);
  const columnDefinitions = useMemo(() => buildColumnDefinitions(bucketName), [bucketName]);
  const openUpload = () => navigate(s3Paths.upload(bucketName, prefix));

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: matchesNamePrefix,
        empty: (
          <EmptyState
            title="No objects"
            description={`You don't have any objects in this ${prefix ? 'folder' : 'bucket'}.`}
            action={<Button onClick={openUpload}>Upload</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No objects match the prefix."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize: preferences.pageSize },
      sorting: {
        defaultState: {
          sortingColumn: { sortingField: NAME_COLUMN_ID, sortingComparator: compareObjectNames },
        },
      },
      selection: { trackBy: 'key' },
    });

  const selectedRows = collectionProps.selectedItems ?? [];

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="objects" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions}
        variant="container"
        selectionType="multi"
        trackBy="key"
        stickyHeader
        wrapLines={preferences.wrapLines}
        contentDensity={preferences.contentDensity}
        loading={isPending}
        loadingText="Loading objects"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Object selection',
          allItemsSelectionLabel: () => 'Select all objects',
          itemSelectionLabel: (_selection, row) => `Select ${row.name}`,
          tableLabel: 'Objects',
        }}
        header={
          <Header
            counter={formatCounter(rows.length, selectedRows.length)}
            description={
              <>
                Objects are the fundamental entities stored in Amazon S3. You can use Amazon S3
                inventory to get a list of all objects in your bucket. For others to access your
                objects, you&apos;ll need to explicitly grant them permissions.{' '}
                <Link
                  href={OBJECTS_DOCUMENTATION_URL}
                  external
                  variant="primary"
                  fontSize="inherit"
                >
                  Learn more
                </Link>
              </>
            }
            actions={
              <ObjectsTableActions
                bucketName={bucketName}
                prefix={prefix}
                selectedRows={selectedRows}
                isRefreshing={isFetching && !isPending}
                onRefresh={() => void refetch()}
              />
            }
          >
            Objects
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find objects by prefix"
            filteringAriaLabel="Find objects by prefix"
            countText={`${filteredItemsCount ?? 0} matches`}
          />
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <ObjectsTablePreferences preferences={preferences} onChange={setPreferences} />
        }
        footer={
          listing?.isTruncated && (
            <Box textAlign="center" color="text-status-inactive">
              Showing the first {rows.length} objects. Narrow the list by opening a folder.
            </Box>
          )
        }
      />
    </SpaceBetween>
  );
}

export function ObjectsTab({ bucketName, prefix }: ObjectsTabProps) {
  // A new table per folder drops the selection and filter of the folder that was left.
  return <ObjectsTable key={prefix} bucketName={bucketName} prefix={prefix} />;
}
