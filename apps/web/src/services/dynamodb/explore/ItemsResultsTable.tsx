import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import CollectionPreferences from '@cloudscape-design/components/collection-preferences';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { KEY_TYPE_LABELS } from '../dynamodb-format';
import type { AttributeValue, Item } from '../dynamodb-types';
import { buildItemColumns, formatCellValue, type ItemColumn } from './item-display';
import { describeKey, extractKey, getItemId, type KeySchema } from './item-keys';
import { downloadCsv, itemsToCsv } from './items-csv';

export const ITEM_PAGE_SIZES = [50, 100, 200, 300];
export const DEFAULT_ITEM_PAGE_SIZE = 50;

const EDIT_ACTION_ID = 'edit';
const DUPLICATE_ACTION_ID = 'duplicate';
const DELETE_ACTION_ID = 'delete';
const DOWNLOAD_SELECTED_ACTION_ID = 'download-selected';
const DOWNLOAD_RESULTS_ACTION_ID = 'download-results';

export interface ItemsTablePreferences {
  pageSize: number;
  wrapLines: boolean;
}

interface ItemsResultsTableProps {
  title: string;
  items: Item[];
  /** Key schemas whose attributes lead the columns: the chosen index's, then the table's. */
  keySchemas: KeySchema[];
  tableKeySchema: KeySchema;
  isLoading: boolean;
  isRefreshing: boolean;
  selectedItems: Item[];
  onSelectionChange: (items: Item[]) => void;
  currentPageNumber: number;
  pagesCount: number;
  hasMorePages: boolean;
  onPageChange: (pageNumber: number) => void;
  preferences: ItemsTablePreferences;
  onPreferencesChange: (preferences: ItemsTablePreferences) => void;
  editItemHref: (key: Item) => string;
  onRefresh: () => void;
  onEdit: (key: Item) => void;
  onDuplicate: (key: Item) => void;
  onDelete: () => void;
  onCreate: () => void;
  /** The name of downloaded CSV files, for example "orders.csv". */
  csvFileName: string;
}

function compareAttributeValues(
  first: AttributeValue | undefined,
  second: AttributeValue | undefined,
) {
  if (first && second && 'N' in first && 'N' in second) {
    return Number(first.N) - Number(second.N);
  }
  return formatCellValue(first).localeCompare(formatCellValue(second));
}

// Starting widths of the resizable columns; without them the key columns take most of the row
const KEY_COLUMN_WIDTH_PX = 220;
const ATTRIBUTE_COLUMN_WIDTH_PX = 180;
const MIN_COLUMN_WIDTH_PX = 100;

function columnHeader(column: ItemColumn) {
  if (!column.keyAttribute) {
    return column.attributeName;
  }
  return (
    <>
      {column.attributeName} <i>({KEY_TYPE_LABELS[column.keyAttribute.type]})</i>
    </>
  );
}

/** The "Items returned" table of Explore items, with one column per attribute name. */
export function ItemsResultsTable(props: ItemsResultsTableProps) {
  const { items: pageItems, keySchemas, tableKeySchema, selectedItems, preferences } = props;
  const columns = buildItemColumns(pageItems, keySchemas);
  const partitionKeyName = tableKeySchema.partitionKey.name;

  const columnDefinitions: TableProps.ColumnDefinition<Item>[] = columns.map((column) => ({
    id: column.attributeName,
    header: columnHeader(column),
    cell: (item) => {
      const text = formatCellValue(item[column.attributeName]);
      if (column.attributeName !== partitionKeyName) {
        return text;
      }
      return (
        <RouterLink href={props.editItemHref(extractKey(item, tableKeySchema))}>{text}</RouterLink>
      );
    },
    sortingComparator: (first, second) =>
      compareAttributeValues(first[column.attributeName], second[column.attributeName]),
    isRowHeader: column.attributeName === partitionKeyName,
    width: column.keyAttribute ? KEY_COLUMN_WIDTH_PX : ATTRIBUTE_COLUMN_WIDTH_PX,
    minWidth: MIN_COLUMN_WIDTH_PX,
  }));

  const { items, collectionProps } = useCollection(pageItems, { sorting: {} });
  const selectedKey = selectedItems.length === 1 && selectedItems[0];

  function download(downloadedItems: readonly Item[]): void {
    downloadCsv(
      props.csvFileName,
      itemsToCsv(downloadedItems, buildItemColumns(downloadedItems, keySchemas)),
    );
  }

  function handleAction(actionId: string): void {
    if (actionId === DOWNLOAD_SELECTED_ACTION_ID) {
      download(selectedItems);
      return;
    }
    if (actionId === DOWNLOAD_RESULTS_ACTION_ID) {
      download(pageItems);
      return;
    }
    if (actionId === DELETE_ACTION_ID) {
      props.onDelete();
      return;
    }
    if (!selectedKey) {
      return;
    }
    const key = extractKey(selectedKey, tableKeySchema);
    if (actionId === EDIT_ACTION_ID) {
      props.onEdit(key);
    } else if (actionId === DUPLICATE_ACTION_ID) {
      props.onDuplicate(key);
    }
  }

  return (
    <Table<Item>
      {...collectionProps}
      variant="container"
      stickyHeader
      resizableColumns
      items={items}
      columnDefinitions={columnDefinitions}
      trackBy={(item) => getItemId(item, tableKeySchema)}
      selectionType="multi"
      selectedItems={selectedItems}
      onSelectionChange={({ detail }) => props.onSelectionChange(detail.selectedItems)}
      wrapLines={preferences.wrapLines}
      loading={props.isLoading}
      loadingText="Loading items"
      ariaLabels={{
        selectionGroupLabel: 'Items selection',
        allItemsSelectionLabel: () => 'Select all items',
        itemSelectionLabel: (_selection, item) =>
          `Select item ${describeKey(extractKey(item, tableKeySchema))}`,
        tableLabel: 'Items returned',
      }}
      header={
        <Header
          counter={`(${pageItems.length})`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh"
                loading={props.isRefreshing}
                onClick={props.onRefresh}
              />
              <ButtonDropdown
                items={[
                  { id: EDIT_ACTION_ID, text: 'Edit item', disabled: selectedItems.length !== 1 },
                  {
                    id: DUPLICATE_ACTION_ID,
                    text: 'Duplicate item',
                    disabled: selectedItems.length !== 1,
                  },
                  {
                    id: DELETE_ACTION_ID,
                    text: 'Delete items',
                    disabled: selectedItems.length === 0,
                  },
                  {
                    id: DOWNLOAD_SELECTED_ACTION_ID,
                    text: 'Download selected items to CSV',
                    disabled: selectedItems.length === 0,
                  },
                  {
                    id: DOWNLOAD_RESULTS_ACTION_ID,
                    text: 'Download results to CSV',
                    disabled: pageItems.length === 0,
                  },
                ]}
                onItemClick={({ detail }) => handleAction(detail.id)}
              >
                Actions
              </ButtonDropdown>
              <Button onClick={props.onCreate}>Create item</Button>
            </SpaceBetween>
          }
        >
          {props.title}
        </Header>
      }
      empty={
        <EmptyState
          title="No items"
          description="No items to display."
          action={<Button onClick={props.onCreate}>Create item</Button>}
        />
      }
      pagination={
        <Pagination
          currentPageIndex={props.currentPageNumber}
          pagesCount={props.pagesCount}
          openEnd={props.hasMorePages}
          onChange={({ detail }) => props.onPageChange(detail.currentPageIndex)}
          ariaLabels={{
            nextPageLabel: 'Next page',
            previousPageLabel: 'Previous page',
            pageLabel: (pageNumber) => `Page ${pageNumber}`,
          }}
        />
      }
      preferences={
        <CollectionPreferences
          title="Preferences"
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          preferences={preferences}
          pageSizePreference={{
            title: 'Page size',
            options: ITEM_PAGE_SIZES.map((value) => ({ value, label: `${value} items` })),
          }}
          wrapLinesPreference={{
            label: 'Wrap lines',
            description: 'Select to see all the text and wrap the lines',
          }}
          onConfirm={({ detail }) =>
            props.onPreferencesChange({
              pageSize: detail.pageSize ?? DEFAULT_ITEM_PAGE_SIZE,
              wrapLines: detail.wrapLines ?? false,
            })
          }
        />
      }
    />
  );
}
