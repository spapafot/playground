import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { RouterLink } from '../../../components/RouterLink';
import { EmptyState } from '../../../components/EmptyState';
import { QueryGate } from '../components/QueryGate';
import { ObjectActionsMenu } from '../object-actions/ObjectActionsMenu';
import {
  formatRowLastModified,
  formatRowSize,
  formatRowStorageClass,
  formatRowType,
  getParentPrefix,
  getRowId,
  toObjectRef,
  toVersionRow,
} from '../s3-format';
import { s3Paths } from '../s3-paths';
import { useObjectVersions } from '../s3-queries';
import type { FileRow } from '../s3-types';

/** A delete marker has no page of its own. */
function VersionCell({ bucketName, row }: { bucketName: string; row: FileRow }) {
  const { version } = row;
  if (!version) return null;
  const label = version.isLatest ? `${version.id} (Current version)` : version.id;
  if (version.isDeleteMarker) return <>{label}</>;
  return <RouterLink href={s3Paths.object(bucketName, toObjectRef(row))}>{label}</RouterLink>;
}

function buildColumnDefinitions(bucketName: string): TableProps.ColumnDefinition<FileRow>[] {
  return [
    {
      id: 'versionId',
      header: 'Version ID',
      cell: (row) => <VersionCell bucketName={bucketName} row={row} />,
      isRowHeader: true,
    },
    { id: 'type', header: 'Type', cell: formatRowType },
    { id: 'lastModified', header: 'Last modified', cell: formatRowLastModified },
    { id: 'size', header: 'Size', cell: formatRowSize },
    { id: 'storageClass', header: 'Storage class', cell: formatRowStorageClass },
  ];
}

interface ObjectVersionsTabProps {
  bucketName: string;
  objectKey: string;
}

export function ObjectVersionsTab({ bucketName, objectKey }: ObjectVersionsTabProps) {
  const query = useObjectVersions(bucketName, objectKey);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const prefix = getParentPrefix(objectKey);
  const rows = (query.data ?? []).map((version) => toVersionRow(version, prefix));
  // By ID, because a refresh can drop a selected version or make another one the current version
  const selectedRows = rows.filter((row) => selectedIds.includes(getRowId(row)));
  return (
    <QueryGate query={query} resourceLabel="versions">
      {(versions) => (
        <Table
          variant="container"
          items={rows}
          columnDefinitions={buildColumnDefinitions(bucketName)}
          trackBy={getRowId}
          selectionType="multi"
          selectedItems={selectedRows}
          onSelectionChange={({ detail }) => setSelectedIds(detail.selectedItems.map(getRowId))}
          ariaLabels={{
            tableLabel: 'Versions',
            selectionGroupLabel: 'Version selection',
            allItemsSelectionLabel: () => 'Select all versions',
            itemSelectionLabel: (_selection, row) => `Select ${row.version?.id ?? ''}`,
          }}
          empty={<EmptyState title="No versions" description="This object has no versions." />}
          header={
            <Header
              variant="h2"
              counter={`(${versions.length})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh versions"
                    loading={query.isFetching}
                    onClick={() => void query.refetch()}
                  />
                  <ObjectActionsMenu
                    bucketName={bucketName}
                    prefix={prefix}
                    rows={selectedRows}
                    label="Actions"
                    returnPath={s3Paths.object(bucketName, { key: objectKey }, 'versions')}
                  />
                </SpaceBetween>
              }
            >
              Versions
            </Header>
          }
        />
      )}
    </QueryGate>
  );
}
