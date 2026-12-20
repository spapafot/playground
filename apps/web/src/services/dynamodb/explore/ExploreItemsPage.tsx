import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TablePickerLayout } from '../components/TablePickerLayout';
import { dynamodbPaths } from '../dynamodb-paths';
import { useTable, useTables } from '../dynamodb-queries';
import type { Item, TableDetail, TableSummary } from '../dynamodb-types';
import { DeleteItemsModal } from './DeleteItemsModal';
import {
  buildDefaultScan,
  buildOperation,
  createDefaultFormValues,
  hasExploreErrors,
  validateExploreForm,
  withLimit,
  type ExploreFormErrors,
} from './explore-model';
import { extractKey, getKeySchema, getTableKeySchema } from './item-keys';
import {
  DEFAULT_ITEM_PAGE_SIZE,
  ItemsResultsTable,
  type ItemsTablePreferences,
} from './ItemsResultsTable';
import { getLastOpenedTable, rememberOpenedTable } from './last-opened-table';
import { ScanQueryForm } from './ScanQueryForm';
import { VectorSearchSection } from './VectorSearchSection';
import { useItemPages } from './use-item-pages';

const NO_ERRORS: ExploreFormErrors = { filters: {} };

function chooseTable(tables: readonly TableSummary[]): string | null {
  const lastOpened = getLastOpenedTable();
  if (lastOpened && tables.some((table) => table.name === lastOpened)) {
    return lastOpened;
  }
  const [first] = [...tables].sort((a, b) => a.name.localeCompare(b.name));
  return first?.name ?? null;
}

/** Explore items without a table opens the last table shown, or else the first one. */
function ExploreItemsRedirect() {
  const navigate = useNavigate();
  const { data: tables, error, isPending, refetch } = useTables();
  const targetTable = tables ? chooseTable(tables) : null;

  useEffect(() => {
    if (targetTable) {
      navigate(dynamodbPaths.exploreTable(targetTable), { replace: true });
    }
  }, [navigate, targetTable]);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="tables" onRetry={() => void refetch()} />
    );
  }
  if (isPending || targetTable) {
    return <LoadingState text="Loading tables" />;
  }
  return (
    <ContentLayout header={<Header variant="h1">Explore items</Header>}>
      <Container>
        <EmptyState
          title="No tables"
          description="You don't have any tables in this Region."
          action={<Button onClick={() => navigate(dynamodbPaths.createTable)}>Create table</Button>}
        />
      </Container>
    </ContentLayout>
  );
}

interface ExploreTableContentProps {
  table: TableDetail;
  isAutopreviewOn: boolean;
  onAutopreviewChange: (isOn: boolean) => void;
}

function formatStatus(count: number, scannedCount: number): string {
  return `Completed. Items returned: ${count}. Items scanned: ${scannedCount}.`;
}

function ExploreTableContent({
  table,
  isAutopreviewOn,
  onAutopreviewChange,
}: ExploreTableContentProps) {
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState<ItemsTablePreferences>({
    pageSize: DEFAULT_ITEM_PAGE_SIZE,
    wrapLines: false,
  });
  const [formValues, setFormValues] = useState(createDefaultFormValues);
  // Errors stay hidden until the first Run, then follow every edit.
  const [hasTriedRun, setHasTriedRun] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Item[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const isSearchAvailable = table.vectorIndexes.some((index) => index.status === 'ACTIVE');
  const pages = useItemPages(
    table.name,
    isAutopreviewOn ? buildDefaultScan(DEFAULT_ITEM_PAGE_SIZE) : null,
  );
  const { data: page, error, isFetching, isPending, isPlaceholderData, refetch } = pages.query;

  const formKeySchema = getKeySchema(table, formValues.indexName);
  const tableKeySchema = getTableKeySchema(table);
  const errors = hasTriedRun ? validateExploreForm(formValues, formKeySchema) : NO_ERRORS;
  const resultIndexName = pages.operation?.input.indexName ?? null;
  const resultTitle = resultIndexName
    ? `Index: ${resultIndexName} - Items returned`
    : `Table: ${table.name} - Items returned`;
  const isRunning = pages.operation !== null && isFetching;
  const statusText = page && !isRunning ? formatStatus(page.count, page.scannedCount) : null;

  function run(): void {
    setHasTriedRun(true);
    if (hasExploreErrors(validateExploreForm(formValues, formKeySchema))) {
      return;
    }
    setSelectedItems([]);
    pages.run(buildOperation(formValues, preferences.pageSize));
  }

  function reset(): void {
    setFormValues(createDefaultFormValues());
    setHasTriedRun(false);
  }

  function changeAutopreview(isOn: boolean): void {
    onAutopreviewChange(isOn);
    if (isOn && !pages.operation) {
      pages.run(buildDefaultScan(preferences.pageSize));
    }
  }

  function changePreferences(next: ItemsTablePreferences): void {
    setPreferences(next);
    if (pages.operation && next.pageSize !== preferences.pageSize) {
      setSelectedItems([]);
      pages.run(withLimit(pages.operation, next.pageSize));
    }
  }

  function changePage(pageNumber: number): void {
    setSelectedItems([]);
    pages.goToPage(pageNumber);
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="m" alignItems="center">
              <Toggle
                checked={isAutopreviewOn}
                onChange={({ detail }) => changeAutopreview(detail.checked)}
              >
                Autopreview
              </Toggle>
              <Button onClick={() => navigate(dynamodbPaths.table(table.name))}>
                View table details
              </Button>
            </SpaceBetween>
          }
        >
          {table.name}
        </Header>
      }
    >
      {isSearching && isSearchAvailable ? (
        <VectorSearchSection
          table={table}
          onModeChange={(mode) => {
            if (mode !== 'search') {
              setIsSearching(false);
              setFormValues((current) => ({ ...current, operation: mode }));
            }
          }}
        />
      ) : (
        <SpaceBetween size="l">
          <ScanQueryForm
            table={table}
            isSearchAvailable={isSearchAvailable}
            onSearch={() => setIsSearching(true)}
            values={formValues}
            errors={errors}
            statusText={statusText}
            isRunning={isRunning}
            onChange={(changes) => setFormValues((current) => ({ ...current, ...changes }))}
            onRun={run}
            onReset={reset}
          />
          {error && (
            <ResourceErrorAlert
              error={error}
              resourceLabel="items"
              onRetry={() => void refetch()}
            />
          )}
          <ItemsResultsTable
            title={resultTitle}
            items={page?.items ?? []}
            keySchemas={[getKeySchema(table, resultIndexName), tableKeySchema]}
            tableKeySchema={tableKeySchema}
            isLoading={pages.operation !== null && (isPending || isPlaceholderData)}
            isRefreshing={isFetching && !isPending && !isPlaceholderData}
            selectedItems={selectedItems}
            onSelectionChange={setSelectedItems}
            currentPageNumber={pages.currentPageNumber}
            pagesCount={pages.pagesCount}
            hasMorePages={pages.hasMorePages}
            onPageChange={changePage}
            preferences={preferences}
            onPreferencesChange={changePreferences}
            editItemHref={(key) => dynamodbPaths.editItem(table.name, key)}
            onRefresh={() => void refetch()}
            onEdit={(key) => navigate(dynamodbPaths.editItem(table.name, key))}
            onDuplicate={(key) => navigate(dynamodbPaths.duplicateItem(table.name, key))}
            onDelete={() => setIsDeleteModalOpen(true)}
            onCreate={() => navigate(dynamodbPaths.createItem(table.name))}
            csvFileName={`${table.name}.csv`}
          />
        </SpaceBetween>
      )}
      {isDeleteModalOpen && (
        <DeleteItemsModal
          tableName={table.name}
          keys={selectedItems.map((item) => extractKey(item, tableKeySchema))}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}

function ExploreTablePage({ tableName }: { tableName: string }) {
  const navigate = useNavigate();
  const { data: table, error, isPending, refetch } = useTable(tableName);
  // Kept above the per-table content so the choice follows the user from table to table.
  const [isAutopreviewOn, setIsAutopreviewOn] = useState(true);

  useEffect(() => {
    rememberOpenedTable(tableName);
  }, [tableName]);

  return (
    <TablePickerLayout
      selectedTableName={tableName}
      onSelectTable={(name) => navigate(dynamodbPaths.exploreTable(name))}
    >
      {error && isNotFound(error) && (
        <NotFoundState
          title="Table not found"
          message={`The table ${tableName} does not exist.`}
          backHref={dynamodbPaths.tables}
          backText="View tables"
        />
      )}
      {error && !isNotFound(error) && (
        <ResourceErrorAlert error={error} resourceLabel="table" onRetry={() => void refetch()} />
      )}
      {isPending && !error && <LoadingState text="Loading table" />}
      {table && (
        <ExploreTableContent
          key={tableName}
          table={table}
          isAutopreviewOn={isAutopreviewOn}
          onAutopreviewChange={setIsAutopreviewOn}
        />
      )}
    </TablePickerLayout>
  );
}

export function ExploreItemsPage() {
  const { table: tableName } = useParams();
  if (!tableName) {
    return <ExploreItemsRedirect />;
  }
  return <ExploreTablePage tableName={tableName} />;
}
