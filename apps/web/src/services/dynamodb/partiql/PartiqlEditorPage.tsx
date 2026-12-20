import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type KeyboardEvent } from 'react';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { TablePickerLayout } from '../components/TablePickerLayout';
import { dynamodbKeys, useTables } from '../dynamodb-queries';
import type { Item, StatementResult } from '../dynamodb-types';
import { buildItemColumns, formatCellValue } from '../explore/item-display';
import type { KeySchema } from '../explore/item-keys';
import { partiqlApi } from './partiql-api';
import {
  isSelectStatement,
  PARTIQL_FETCH_LIMIT,
  selectAllStatement,
  tableNameOfStatement,
} from './partiql-statement';

type ResultView = 'table' | 'json';

interface RunVariables {
  statement: string;
  nextToken?: string;
}

const STATEMENT_ROWS = 8;
/** Rows shown at once; the fetched items are paged in the browser, as in Explore items. */
const RESULTS_PAGE_SIZE = 50;
const EMPTY_STATEMENT_MESSAGE = 'Enter a PartiQL statement.';

function ResultsContainer({
  items,
  keySchemas,
  hasNextPage,
  isLoadingNextPage,
  onNextPage,
}: {
  items: Item[];
  keySchemas: KeySchema[];
  hasNextPage: boolean;
  isLoadingNextPage: boolean;
  onNextPage: () => void;
}) {
  const [view, setView] = useState<ResultView>('table');
  const columns = buildItemColumns(items, keySchemas);
  const {
    items: pageItems,
    paginationProps,
    collectionProps,
  } = useCollection(items, { pagination: { pageSize: RESULTS_PAGE_SIZE } });

  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${items.length}${hasNextPage ? '+' : ''})`}
          description={
            hasNextPage
              ? `DynamoDB has more results. Each page you retrieve adds up to ${PARTIQL_FETCH_LIMIT.toLocaleString('en-US')} items.`
              : undefined
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <SegmentedControl
                label="Result view"
                selectedId={view}
                options={[
                  { id: 'table', text: 'Table view' },
                  { id: 'json', text: 'JSON view' },
                ]}
                onChange={({ detail }) => setView(detail.selectedId as ResultView)}
              />
              {hasNextPage && (
                <Button loading={isLoadingNextPage} onClick={onNextPage}>
                  Retrieve next page
                </Button>
              )}
            </SpaceBetween>
          }
        >
          Items returned
        </Header>
      }
    >
      <SpaceBetween size="s">
        <Box float="right">
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        </Box>
        {view === 'json' ? (
          <JsonBlock
            text={JSON.stringify(pageItems, null, 2)}
            label="Items returned"
            showCopyButton
          />
        ) : (
          <Table
            {...collectionProps}
            variant="embedded"
            items={pageItems}
            ariaLabels={{ tableLabel: 'Items returned' }}
            columnDefinitions={columns.map((column) => ({
              id: column.attributeName,
              header: column.attributeName,
              cell: (item: Item) => formatCellValue(item[column.attributeName]),
            }))}
            empty={<Box textAlign="center">The statement returned no items.</Box>}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

/** The keys of the table the statement reads, when the tables list has it. */
function useStatementKeySchemas(statement: string): KeySchema[] {
  const tables = useTables();
  const tableName = tableNameOfStatement(statement);
  const table = tables.data?.find((candidate) => candidate.name === tableName);
  return table ? [{ partitionKey: table.partitionKey, sortKey: table.sortKey }] : [];
}

/** Built without a capture: runs one PartiQL statement at a time, with paged results. */
export function PartiqlEditorPage() {
  const queryClient = useQueryClient();
  const [selectedTable, setSelectedTable] = useState('');
  const [statement, setStatement] = useState('');
  const [statementError, setStatementError] = useState<string | undefined>();
  const [lastStatement, setLastStatement] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [result, setResult] = useState<StatementResult | null>(null);
  const keySchemas = useStatementKeySchemas(lastStatement);
  const run = useMutation<StatementResult, ApiError, RunVariables>({
    mutationFn: ({ statement: text, nextToken }) =>
      partiqlApi.executeStatement({
        statement: text,
        parameters: [],
        nextToken,
        // Only reads return items to page through
        ...(isSelectStatement(text) ? { limit: PARTIQL_FETCH_LIMIT } : {}),
      }),
    onSuccess: (page, { nextToken }) => {
      setResult(page);
      setItems((current) => (nextToken ? [...current, ...page.items] : page.items));
      // A write statement changes items that Explore items may have cached
      void queryClient.invalidateQueries({ queryKey: dynamodbKeys.all });
    },
  });

  function clearResult(): void {
    run.reset();
    setResult(null);
    setItems([]);
    setLastStatement('');
  }

  function runStatement(): void {
    const text = statement.trim();
    clearResult();
    if (!text) {
      setStatementError(EMPTY_STATEMENT_MESSAGE);
      return;
    }
    setStatementError(undefined);
    setLastStatement(text);
    run.mutate({ statement: text });
  }

  function clearEditor(): void {
    setStatement('');
    setStatementError(undefined);
    clearResult();
  }

  function chooseTable(tableName: string): void {
    setSelectedTable(tableName);
    setStatement(selectAllStatement(tableName));
    setStatementError(undefined);
  }

  function runOnShortcut(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      runStatement();
    }
  }

  return (
    <TablePickerLayout selectedTableName={selectedTable} onSelectTable={chooseTable}>
      <SpaceBetween size="l">
        <Header
          variant="h1"
          info={<InfoLink topic="PartiQL editor" />}
          description="Query and change items with PartiQL, a SQL-compatible query language. Choose a table to start with a SELECT statement."
        >
          PartiQL editor
        </Header>
        <Container>
          <SpaceBetween size="m">
            <FormField
              label="Query"
              constraintText="Press Ctrl+Enter to run."
              errorText={statementError}
              stretch
            >
              {/* The wrapper only listens for the Ctrl+Enter run shortcut */}
              <div onKeyDown={runOnShortcut}>
                <Textarea
                  value={statement}
                  rows={STATEMENT_ROWS}
                  spellcheck={false}
                  placeholder='SELECT * FROM "table-name"'
                  ariaLabel="PartiQL statement"
                  onChange={({ detail }) => setStatement(detail.value)}
                />
              </div>
            </FormField>
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="primary" loading={run.isPending && !result} onClick={runStatement}>
                Run
              </Button>
              <Button onClick={clearEditor}>Clear</Button>
            </SpaceBetween>
          </SpaceBetween>
        </Container>
        {run.error && (
          <Alert type="error" header="The statement failed">
            {run.error.message}
          </Alert>
        )}
        {result && !run.error && (
          <>
            {items.length === 0 && !isSelectStatement(lastStatement) ? (
              <Alert type="success">The statement ran successfully.</Alert>
            ) : (
              <ResultsContainer
                items={items}
                keySchemas={keySchemas}
                hasNextPage={result.nextToken !== null}
                isLoadingNextPage={run.isPending}
                onNextPage={() =>
                  result.nextToken &&
                  run.mutate({ statement: lastStatement, nextToken: result.nextToken })
                }
              />
            )}
          </>
        )}
      </SpaceBetween>
    </TablePickerLayout>
  );
}
