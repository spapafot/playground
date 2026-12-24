import { useCollection } from '@cloudscape-design/collection-hooks';
import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useBuckets } from '../../api/queries';
import type { Bucket } from '../../api/types';
import { EmptyState } from '../../components/EmptyState';
import { InfoLink } from '../../components/InfoLink';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { RouterLink } from '../../components/RouterLink';
import { TablePreferences } from '../../components/TablePreferences';
import { useNotifications } from '../../shell/notifications';
import { formatDateTime, formatRegion } from '../../utils/format';
import { matchCountText } from '../../utils/match-count';
import { formatSelectionCounter } from '../../utils/table-text';
import { useExternalAccessCounts } from './access-analyzer/access-analyzer-queries';
import { ExternalAccessSummary } from './access-analyzer/ExternalAccessSummary';
import { directoryBucketPaths } from './directory-buckets/directory-buckets-paths';
import { DirectoryBucketsTable } from './directory-buckets/DirectoryBucketsTable';
import { s3Paths } from './s3-paths';

const GENERAL_PURPOSE_TAB_ID = 'general-purpose';
const DIRECTORY_TAB_ID = 'directory';
const RESOURCE_LABEL = 'buckets';
/** The console lists 100 buckets per page. */
const DEFAULT_BUCKET_PAGE_SIZE = 100;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<Bucket>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (bucket) => <RouterLink href={s3Paths.bucket(bucket.name)}>{bucket.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'region',
    header: 'AWS Region',
    cell: (bucket) => formatRegion(bucket.region),
    sortingField: 'region',
  },
  {
    id: 'creationDate',
    header: 'Creation date',
    cell: (bucket) => formatDateTime(bucket.creationDate),
    sortingField: 'creationDate',
  },
];

function matchesBucketName(bucket: Bucket, filteringText: string): boolean {
  return bucket.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

export function BucketListPage() {
  const { data: buckets, error, isPending, isFetching, refetch } = useBuckets();
  const externalAccessCounts = useExternalAccessCounts();
  const { notify } = useNotifications();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const openCreateBucket = () => navigate(s3Paths.createBucket);
  const [pageSize, setPageSize] = useState(DEFAULT_BUCKET_PAGE_SIZE);
  const [wrapLines, setWrapLines] = useState(true);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(buckets ?? [], {
      filtering: {
        filteringFunction: matchesBucketName,
        empty: (
          <EmptyState
            title="No buckets"
            description="You don't have any buckets in the emulator."
            action={<Button onClick={openCreateBucket}>Create bucket</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No buckets match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name' },
    });

  // The selection keeps the bucket as it was when selected; a refresh may have changed or lost it
  const selectedName = collectionProps.selectedItems?.[0]?.name;
  const selectedBucket = buckets?.find((bucket) => bucket.name === selectedName);
  const totalCount = buckets?.length ?? 0;

  async function copySelectedArn(bucket: Bucket): Promise<void> {
    try {
      await navigator.clipboard.writeText(bucket.arn);
      notify({ id: 'copy-arn', type: 'success', content: `ARN copied: ${bucket.arn}` });
    } catch {
      notify({ id: 'copy-arn', type: 'error', content: 'Failed to copy the ARN.' });
    }
  }

  const bucketTable = (
    <SpaceBetween size="m">
      {externalAccessCounts && <ExternalAccessSummary counts={externalAccessCounts} />}
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="single"
        trackBy="name"
        loading={isPending}
        loadingText="Loading buckets"
        enableKeyboardNavigation
        stickyHeader
        wrapLines={wrapLines}
        ariaLabels={{
          selectionGroupLabel: 'General purpose bucket selection',
          itemSelectionLabel: (_selection, bucket) => `Select ${bucket.name}`,
          tableLabel: 'General purpose buckets',
        }}
        header={
          <Header
            counter={formatSelectionCounter(totalCount, selectedBucket !== undefined)}
            info={<InfoLink topic="General purpose buckets" />}
            description="Buckets are containers for data stored in S3."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh Buckets"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  iconName="copy"
                  disabled={!selectedBucket}
                  onClick={() => selectedBucket && void copySelectedArn(selectedBucket)}
                >
                  Copy ARN
                </Button>
                <Button
                  disabled={!selectedBucket}
                  onClick={() =>
                    selectedBucket && navigate(s3Paths.emptyBucket(selectedBucket.name))
                  }
                >
                  Empty
                </Button>
                <Button
                  disabled={!selectedBucket}
                  onClick={() =>
                    selectedBucket && navigate(s3Paths.deleteBucket(selectedBucket.name))
                  }
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={openCreateBucket}>
                  Create bucket
                </Button>
              </SpaceBetween>
            }
          >
            General purpose buckets
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find buckets by name"
            filteringAriaLabel="Find buckets by name"
            countText={matchCountText(filteredItemsCount)}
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
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            wrapLines={{ value: wrapLines, onChange: setWrapLines }}
          />
        }
      />
    </SpaceBetween>
  );

  return (
    <ContentLayout header={<Header variant="h1">Buckets</Header>}>
      <Tabs
        ariaLabel="Bucket types"
        activeTabId={
          pathname === directoryBucketPaths.list ? DIRECTORY_TAB_ID : GENERAL_PURPOSE_TAB_ID
        }
        onChange={({ detail }) =>
          navigate(
            detail.activeTabId === DIRECTORY_TAB_ID ? directoryBucketPaths.list : s3Paths.buckets,
          )
        }
        tabs={[
          {
            id: GENERAL_PURPOSE_TAB_ID,
            label: (
              <SpaceBetween direction="horizontal" size="s">
                <span>General purpose buckets</span>
                <Badge color="grey">All AWS Regions</Badge>
              </SpaceBetween>
            ),
            content: bucketTable,
          },
          {
            id: DIRECTORY_TAB_ID,
            label: 'Directory buckets',
            content: <DirectoryBucketsTable />,
          },
        ]}
      />
    </ContentLayout>
  );
}
