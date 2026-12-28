import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';
import {
  documentStatusType,
  formatDataSourceType,
  isDocumentDeleting,
} from '../knowledge-bases-format';
import { knowledgeBasesPaths } from '../knowledge-bases-paths';
import { useDocuments } from '../knowledge-bases-queries';
import type { DataSource, IngestionJob, KnowledgeBaseDocument } from '../knowledge-bases-types';
import { SourceLink } from '../retrieval-test/SourceLink';
import { DeleteDocumentsModal } from './DeleteDocumentsModal';

/**
 * With fixed widths: the side navigation opens after a form, which would cut measured columns.
 * "Status reason" is Playground's own.
 */
function columnDefinitions(
  documentSource: string,
): TableProps.ColumnDefinition<KnowledgeBaseDocument>[] {
  return [
    {
      id: 'id',
      header: 'Document identifier',
      cell: ({ id }) => <SourceLink source={id} />,
      sortingField: 'id',
      width: 360,
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      // The console shows the value of the API
      cell: ({ status }) => (
        <StatusIndicator type={documentStatusType(status)}>{status}</StatusIndicator>
      ),
      sortingField: 'status',
      width: 180,
    },
    {
      id: 'statusReason',
      header: 'Status reason',
      cell: ({ statusReason }) => statusReason ?? EMPTY_VALUE,
      width: 220,
    },
    { id: 'source', header: 'Document source', cell: () => documentSource, width: 180 },
    {
      id: 'updatedAt',
      header: 'Updated date',
      cell: ({ updatedAt }) => formatDateTime(updatedAt),
      sortingField: 'updatedAt',
      width: 240,
    },
  ];
}

interface DocumentsTableProps {
  dataSource: DataSource & { type: 'CUSTOM' | 'S3' };
  latestSync: IngestionJob | null;
}

/** The "Documents" section of a data source. */
export function DocumentsTable({ dataSource, latestSync }: DocumentsTableProps) {
  const navigate = useNavigate();
  const { id: dataSourceId, knowledgeBaseId, type } = dataSource;
  const isCustom = type === 'CUSTOM';
  const {
    data: documents,
    error,
    isPending,
    isFetching,
    refetch,
  } = useDocuments(knowledgeBaseId, dataSourceId, latestSync);
  const [deletingIds, setDeletingIds] = useState<string[] | null>(null);
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(documents ?? [], {
      filtering: {
        fields: ['id'],
        empty: (
          <EmptyState
            title="No document"
            description={
              isCustom
                ? 'Add documents to make them available to the Knowledge Base.'
                : 'Sync the data source or add single documents.'
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No document matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: { defaultState: { sortingColumn: { sortingField: 'id' } } },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
      selection: { trackBy: 'id' },
    });
  const selected = selectedRows(documents, collectionProps.selectedItems, ({ id }) => id);
  const totalCount = documents?.length ?? 0;
  const isAvailable = dataSource.status === 'AVAILABLE';

  function openS3Form(): void {
    navigate(knowledgeBasesPaths.addS3Documents(knowledgeBaseId, dataSourceId));
  }

  function openForm(itemId: string): void {
    if (itemId === 's3') openS3Form();
    else navigate(knowledgeBasesPaths.addDocuments(knowledgeBaseId, dataSourceId));
  }

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="documents" onRetry={() => void refetch()} />
    );
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(formatDataSourceType(dataSource))}
        selectionType="multi"
        trackBy="id"
        loading={isPending}
        loadingText="Loading documents"
        resizableColumns
        wrapLines
        ariaLabels={{
          selectionGroupLabel: 'Document selection',
          allItemsSelectionLabel: () => 'Select all documents',
          itemSelectionLabel: (_selection, { id }) => `Select ${id}`,
          tableLabel: 'Documents',
        }}
        header={
          <Header
            counter={selected.length > 0 ? `(${selected.length}/${totalCount})` : `(${totalCount})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh documents"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selected.length === 0 || selected.some(isDocumentDeleting)}
                  onClick={() => setDeletingIds(selected.map(({ id }) => id))}
                >
                  Delete document
                </Button>
                {isCustom ? (
                  <ButtonDropdown
                    variant="primary"
                    disabled={!isAvailable}
                    items={[
                      { id: 'direct', text: 'Add document directly' },
                      { id: 's3', text: 'Add S3 documents' },
                    ]}
                    onItemClick={({ detail }) => openForm(detail.id)}
                  >
                    Add documents
                  </ButtonDropdown>
                ) : (
                  <Button disabled={!isAvailable} onClick={openS3Form}>
                    Add S3 documents
                  </Button>
                )}
              </SpaceBetween>
            }
          >
            Documents
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find document"
            filteringAriaLabel="Find document"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
      {deletingIds && (
        <DeleteDocumentsModal
          knowledgeBaseId={knowledgeBaseId}
          dataSourceId={dataSourceId}
          dataSourceType={type}
          ids={deletingIds}
          onDismiss={() => setDeletingIds(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
