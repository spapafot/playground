import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { formatBytes } from '../s3-format';
import { formatItemsCounter, type UploadItem } from './upload-items';
import { matchCountText } from '../../../utils/match-count';

const PAGE_SIZE = 50;

export const PAGINATION_LABELS = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

/** Shared by the status table, which shows the same files plus their outcome. */
export const UPLOAD_ITEM_COLUMNS = {
  folder: (item: UploadItem) => item.folder || EMPTY_VALUE,
  type: (item: UploadItem) => item.file.type || EMPTY_VALUE,
  size: (item: UploadItem) => formatBytes(item.file.size),
};

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UploadItem>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => item.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'folder', header: 'Folder', cell: UPLOAD_ITEM_COLUMNS.folder, sortingField: 'folder' },
  { id: 'type', header: 'Type', cell: UPLOAD_ITEM_COLUMNS.type },
  { id: 'size', header: 'Size', cell: UPLOAD_ITEM_COLUMNS.size },
];

export function matchesItemName(item: UploadItem, filteringText: string): boolean {
  return item.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

interface UploadFilesTableProps {
  items: UploadItem[];
  onRemove: (itemIds: string[]) => void;
  onAddFiles: () => void;
  onAddFolder: () => void;
}

export function UploadFilesTable({
  items,
  onRemove,
  onAddFiles,
  onAddFolder,
}: UploadFilesTableProps) {
  const collection = useCollection(items, {
    filtering: {
      filteringFunction: matchesItemName,
      empty: (
        <EmptyState
          title="No files or folders"
          description="You have not chosen any files or folders to upload."
        />
      ),
      noMatch: (
        <EmptyState
          title="No matches"
          description="No files match the filter."
          action={<Button onClick={() => collection.actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    },
    pagination: { pageSize: PAGE_SIZE },
    sorting: {},
    selection: { trackBy: 'id' },
  });
  const selectedItems = collection.collectionProps.selectedItems ?? [];

  return (
    <Table
      {...collection.collectionProps}
      items={collection.items}
      columnDefinitions={COLUMN_DEFINITIONS}
      selectionType="multi"
      trackBy="id"
      ariaLabels={{
        selectionGroupLabel: 'File selection',
        allItemsSelectionLabel: () => 'Select all files',
        itemSelectionLabel: (_selection, item) => `Select ${item.id}`,
        tableLabel: 'Files and folders',
      }}
      header={
        <Header
          counter={formatItemsCounter(items)}
          description="All files and folders in this table will be uploaded."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={selectedItems.length === 0}
                onClick={() => onRemove(selectedItems.map((item) => item.id))}
              >
                Remove
              </Button>
              <Button onClick={onAddFiles}>Add files</Button>
              <Button onClick={onAddFolder}>Add folder</Button>
            </SpaceBetween>
          }
        >
          Files and folders
        </Header>
      }
      filter={
        <TextFilter
          {...collection.filterProps}
          filteringPlaceholder="Find by name"
          filteringAriaLabel="Find by name"
          countText={matchCountText(collection.filteredItemsCount)}
        />
      }
      pagination={<Pagination {...collection.paginationProps} ariaLabels={PAGINATION_LABELS} />}
    />
  );
}
