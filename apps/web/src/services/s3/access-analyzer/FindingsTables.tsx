import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { s3Paths } from '../s3-paths';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import type { useBucketFindings } from './access-analyzer-queries';
import {
  formatAccessLevels,
  formatFindingStatus,
  formatPrincipals,
  formatSharedThrough,
} from './access-analyzer-text';
import type { BucketFinding } from './access-analyzer-types';
import { BlockPublicAccessModal } from './AccessAnalyzerModals';

interface FindingsTableProps {
  query: ReturnType<typeof useBucketFindings>;
}

const BUCKET_COLUMN: TableProps.ColumnDefinition<BucketFinding> = {
  id: 'bucketName',
  header: 'Bucket name',
  cell: ({ bucketName }) => (
    <RouterLink href={s3Paths.bucketTab(bucketName, 'permissions')}>{bucketName}</RouterLink>
  ),
  sortingField: 'bucketName',
  isRowHeader: true,
};

const FINDING_COLUMNS: TableProps.ColumnDefinition<BucketFinding>[] = [
  { id: 'sources', header: 'Shared through', cell: formatSharedThrough },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => formatFindingStatus(status),
    sortingField: 'status',
  },
  { id: 'accessLevels', header: 'Access level', cell: formatAccessLevels },
  { id: 'principals', header: 'External principal', cell: formatPrincipals },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: ({ updatedAt }) => formatDateTime(updatedAt),
    sortingField: 'updatedAt',
  },
];

const SHARED_COLUMNS = [BUCKET_COLUMN, ...FINDING_COLUMNS];
const PUBLIC_COLUMNS: TableProps.ColumnDefinition<BucketFinding>[] = [
  ...SHARED_COLUMNS,
  {
    id: 'isPublicAccessBlocked',
    header: 'Block all public access',
    cell: ({ isPublicAccessBlocked }) => (isPublicAccessBlocked ? 'On' : 'Off'),
  },
];

/** A bucket can have several findings, so the row key also holds the finding's ID. */
const findingKey = ({ bucketName, id }: BucketFinding) => `${bucketName} ${id}`;
const findingText = (finding: BucketFinding) =>
  `${finding.bucketName} ${formatPrincipals(finding)}`;

export function PublicFindingsTable({ query }: FindingsTableProps) {
  const [bucketToBlock, setBucketToBlock] = useState<string | null>(null);
  const findings = query.data?.filter(({ isPublic }) => isPublic);

  return (
    <>
      <S3ResourceTable
        title="Public access findings"
        resourceLabel="public access findings"
        description="Buckets with a policy that allows anyone on the internet."
        query={{ ...query, data: findings }}
        itemKey={findingKey}
        searchText={findingText}
        filterPlaceholder="Find findings"
        emptyDescription="No bucket policy allows public access."
        defaultSortingField="bucketName"
        renderActions={(selected) => (
          <Button
            disabled={!selected || selected.isPublicAccessBlocked === true}
            onClick={() => selected && setBucketToBlock(selected.bucketName)}
          >
            Block all public access
          </Button>
        )}
        columnDefinitions={PUBLIC_COLUMNS}
      />
      {bucketToBlock && (
        <BlockPublicAccessModal
          bucketName={bucketToBlock}
          onDismiss={() => setBucketToBlock(null)}
        />
      )}
    </>
  );
}

export function SharedFindingsTable({ query }: FindingsTableProps) {
  const findings = query.data?.filter(({ isPublic }) => !isPublic);

  return (
    <S3ResourceTable
      title="Cross-account access findings"
      resourceLabel="cross-account access findings"
      description="Buckets that are shared with other AWS accounts or under a condition."
      query={{ ...query, data: findings }}
      itemKey={findingKey}
      searchText={findingText}
      filterPlaceholder="Find findings"
      emptyDescription="No bucket policy shares a bucket with another account."
      defaultSortingField="bucketName"
      columnDefinitions={SHARED_COLUMNS}
    />
  );
}
