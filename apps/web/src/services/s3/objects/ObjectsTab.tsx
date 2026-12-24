import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import Toggle from '@cloudscape-design/components/toggle';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { ObjectNameCell } from '../components/ObjectNameCell';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import {
  compareObjectNames,
  formatRowLastModified,
  formatRowSize,
  formatRowStorageClass,
  formatRowType,
  getRowId,
  toObjectRows,
  toVersionRows,
} from '../s3-format';
import { s3Paths, SHOW_VERSIONS_PARAM } from '../s3-paths';
import { useObjectListing, useVersionListing } from '../s3-queries';
import type { ObjectRow } from '../s3-types';
import { ObjectsTableActions } from './ObjectsTableActions';
import {
  DEFAULT_OBJECTS_PREFERENCES,
  ObjectsTablePreferences,
  type ObjectsPreferences,
} from './ObjectsTablePreferences';
import { matchCountText } from '../../../utils/match-count';

const OBJECTS_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/AmazonS3/latest/userguide/UsingObjects.html';
/** Sorts folders, which have no size or date, before every file. */
const FOLDER_SORT_VALUE = -1;

function getRowSize(row: ObjectRow): number {
  return row.kind === 'folder' ? FOLDER_SORT_VALUE : row.size;
}

function getRowTimestamp(row: ObjectRow): number {
  if (row.kind === 'folder' || !row.lastModified) {
    return FOLDER_SORT_VALUE;
  }
  return new Date(row.lastModified).getTime();
}

const NAME_COLUMN_ID = 'name';

const VERSION_COLUMN: TableProps.ColumnDefinition<ObjectRow> = {
  id: 'versionId',
  header: 'Version ID',
  cell: (row) => (row.kind === 'file' && row.version?.id) || EMPTY_VALUE,
};

function buildColumnDefinitions(
  bucketName: string,
  showsVersions: boolean,
): TableProps.ColumnDefinition<ObjectRow>[] {
  return [
    {
      id: NAME_COLUMN_ID,
      header: 'Name',
      cell: (row) => (
        <ObjectNameCell bucketName={bucketName} row={row} showsVersions={showsVersions} />
      ),
      sortingField: NAME_COLUMN_ID,
      sortingComparator: compareObjectNames,
      isRowHeader: true,
      // Keeps the icon next to the name when the version IDs take the room
      minWidth: 200,
    },
    ...(showsVersions ? [VERSION_COLUMN] : []),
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
      cell: formatRowLastModified,
      sortingComparator: (first, second) => getRowTimestamp(first) - getRowTimestamp(second),
    },
    {
      id: 'size',
      header: 'Size',
      cell: formatRowSize,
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
  const [searchParams, setSearchParams] = useSearchParams();
  // Directory buckets keep no versions, whatever the URL says
  const showsVersions =
    !isDirectoryBucketName(bucketName) && searchParams.get(SHOW_VERSIONS_PARAM) === 'true';
  const objectListing = useObjectListing(bucketName, prefix, !showsVersions);
  const versionListing = useVersionListing(bucketName, prefix, showsVersions);
  const { error, isPending, isFetching, refetch } = showsVersions ? versionListing : objectListing;
  const [preferences, setPreferences] = useState<ObjectsPreferences>(DEFAULT_OBJECTS_PREFERENCES);
  const rows = useMemo(() => {
    if (showsVersions) return versionListing.data ? toVersionRows(versionListing.data, prefix) : [];
    return objectListing.data ? toObjectRows(objectListing.data, prefix) : [];
  }, [showsVersions, versionListing.data, objectListing.data, prefix]);
  const isTruncated = (showsVersions ? versionListing : objectListing).data?.isTruncated;
  const columnDefinitions = useMemo(
    () => buildColumnDefinitions(bucketName, showsVersions),
    [bucketName, showsVersions],
  );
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
      selection: { trackBy: getRowId },
    });

  // The selection keeps the rows as they were when selected; a refresh may have changed or lost one
  const selectedIds = new Set((collectionProps.selectedItems ?? []).map(getRowId));
  const selectedRows = rows.filter((row) => selectedIds.has(getRowId(row)));

  function toggleVersions(isOn: boolean): void {
    // Objects and versions are different rows, so a selection can't carry over
    actions.setSelectedItems([]);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (isOn) next.set(SHOW_VERSIONS_PARAM, 'true');
        else next.delete(SHOW_VERSIONS_PARAM);
        return next;
      },
      { replace: true },
    );
  }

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
        trackBy={getRowId}
        stickyHeader
        wrapLines={preferences.wrapLines}
        contentDensity={preferences.contentDensity}
        loading={isPending}
        loadingText="Loading objects"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Object selection',
          allItemsSelectionLabel: () => 'Select all objects',
          itemSelectionLabel: (_selection, row) =>
            row.kind === 'file' && row.version
              ? `Select ${row.name} version ${row.version.id}`
              : `Select ${row.name}`,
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
                listPath={s3Paths.folder(bucketName, prefix, showsVersions)}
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
          <SpaceBetween direction="horizontal" size="m" alignItems="center">
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find objects by prefix"
              filteringAriaLabel="Find objects by prefix"
              countText={matchCountText(filteredItemsCount)}
            />
            {/* Directory buckets keep no versions: S3 refuses to list them */}
            {!isDirectoryBucketName(bucketName) && (
              <Toggle
                checked={showsVersions}
                onChange={({ detail }) => toggleVersions(detail.checked)}
              >
                Show versions
              </Toggle>
            )}
          </SpaceBetween>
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
          isTruncated && (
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
