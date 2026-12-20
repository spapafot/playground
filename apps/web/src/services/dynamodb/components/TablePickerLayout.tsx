import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PanelLayout from '@cloudscape-design/components/panel-layout';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState, type ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useTables } from '../dynamodb-queries';
import type { TableSummary } from '../dynamodb-types';
import { StarredTableName } from './FavoriteStar';
import { matchesTableName, matchesTagFilter, NO_TAG_FILTER, type TagFilter } from './table-filters';
import { TagKeySelect, TagValueSelect } from './TagFilterSelects';

import '../dynamodb.css';

const DEFAULT_PANEL_SIZE_PX = 280;
const MIN_PANEL_SIZE_PX = 200;
const MAX_PANEL_SIZE_PX = 520;

interface TablePickerProps {
  selectedTableName: string;
  onSelectTable: (tableName: string) => void;
  onClose: () => void;
}

function TablePicker({ selectedTableName, onSelectTable, onClose }: TablePickerProps) {
  const { data: tables, isPending } = useTables();
  const [tagFilter, setTagFilter] = useState<TagFilter>(NO_TAG_FILTER);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const allTables = tables ?? [];
  const tablesMatchingTag = allTables.filter((table) => matchesTagFilter(table, tagFilter));

  const { items, collectionProps, filterProps, paginationProps } = useCollection(
    tablesMatchingTag,
    {
      filtering: {
        filteringFunction: matchesTableName,
        empty: <EmptyState title="No tables" description="No tables to display." />,
        noMatch: <EmptyState title="No matches" description="No tables match the filter." />,
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    },
  );
  const selectedTable = allTables.find((table) => table.name === selectedTableName);

  return (
    <div className="lc-ddb-table-picker">
      <Table<TableSummary>
        {...collectionProps}
        variant="borderless"
        // Long table names wrap instead of scrolling the narrow panel sideways
        wrapLines
        items={items}
        trackBy="name"
        selectionType="single"
        selectedItems={selectedTable ? [selectedTable] : []}
        onSelectionChange={({ detail }) => {
          const tableName = detail.selectedItems[0]?.name;
          if (tableName) {
            onSelectTable(tableName);
          }
        }}
        loading={isPending}
        loadingText="Loading tables"
        ariaLabels={{
          selectionGroupLabel: 'Tables',
          itemSelectionLabel: (_selection, table) => `Table: ${table.name}`,
          tableLabel: 'Tables',
        }}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (table) => (
              <StarredTableName tableName={table.name}>{table.name}</StarredTableName>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
        ]}
        header={
          <Header
            variant="h2"
            counter={`(${allTables.length})`}
            actions={<Button variant="icon" iconName="close" ariaLabel="Close" onClick={onClose} />}
          >
            Tables
          </Header>
        }
        filter={
          <SpaceBetween size="xs">
            <TagKeySelect tables={allTables} filter={tagFilter} onChange={setTagFilter} />
            <TagValueSelect tables={allTables} filter={tagFilter} onChange={setTagFilter} />
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find tables"
              filteringAriaLabel="Find tables"
            />
          </SpaceBetween>
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="tables"
            onPageSizeChange={setPageSize}
          />
        }
      />
    </div>
  );
}

interface TablePickerLayoutProps extends Omit<TablePickerProps, 'onClose'> {
  children: ReactNode;
}

/**
 * The table page and Explore items share this split view: a resizable "Tables" picker on the
 * left and the page content on the right.
 */
export function TablePickerLayout({
  selectedTableName,
  onSelectTable,
  children,
}: TablePickerLayoutProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(true);

  if (!isPickerOpen) {
    return (
      <div className="lc-ddb-picker-collapsed">
        <Box padding={{ right: 's' }}>
          <Button
            variant="icon"
            iconName="angle-right"
            ariaLabel="Open tables panel"
            onClick={() => setIsPickerOpen(true)}
          />
        </Box>
        <div className="lc-ddb-picker-main">{children}</div>
      </div>
    );
  }

  return (
    <PanelLayout
      panelPosition="side-start"
      resizable
      defaultPanelSize={DEFAULT_PANEL_SIZE_PX}
      minPanelSize={MIN_PANEL_SIZE_PX}
      maxPanelSize={MAX_PANEL_SIZE_PX}
      i18nStrings={{
        resizeHandleAriaLabel: 'Resize tables panel',
        resizeHandleTooltipText: 'Drag or select to resize',
      }}
      panelContent={
        <TablePicker
          selectedTableName={selectedTableName}
          onSelectTable={onSelectTable}
          onClose={() => setIsPickerOpen(false)}
        />
      }
      mainContent={<div className="lc-ddb-picker-main">{children}</div>}
    />
  );
}
