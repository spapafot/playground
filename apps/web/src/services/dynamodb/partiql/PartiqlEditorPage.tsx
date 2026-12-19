import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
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
import { dynamodbKeys } from '../dynamodb-queries';
import type { Item, StatementResult } from '../dynamodb-types';
import { buildItemColumns, formatCellValue } from '../explore/item-display';
import { partiqlApi } from './partiql-api';

type ResultView = 'table' | 'json';

interface RunVariables {
  statement: string;
  nextToken?: string;
}

const STATEMENT_ROWS = 8;

/** Quotes the name the way PartiQL needs for names with dots or hyphens. */
export function selectAllStatement(tableName: string): string {
  return `SELECT * FROM "${tableName.replaceAll('"', '""')}"`;
}

function ResultsContainer({
  items,
  hasNextPage,
  isLoadingNextPage,
  onNextPage,
}: {
  items: Item[];
  hasNextPage: boolean;
  isLoadingNextPage: boolean;
  onNextPage: () => void;
}) {
  const [view, setView] = useState<ResultView>('table');
  const columns = buildItemColumns(items, []);

  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={`(${items.length})`}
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
      {view === 'json' ? (
        <JsonBlock text={JSON.stringify(items, null, 2)} label="Items returned" showCopyButton />
      ) : (
        <Table
          variant="embedded"
          items={items}
          ariaLabels={{ tableLabel: 'Items returned' }}
          columnDefinitions={columns.map((column) => ({
            id: column.attributeName,
            header: column.attributeName,
            cell: (item: Item) => formatCellValue(item[column.attributeName]),
          }))}
          empty={<Box textAlign="center">The statement returned no items.</Box>}
        />
      )}
    </Container>
  );
}

/** Built without a capture: runs one PartiQL statement at a time, with paged results. */
export function PartiqlEditorPage() {
  const queryClient = useQueryClient();
  const [selectedTable, setSelectedTable] = useState('');
  const [statement, setStatement] = useState('');
  const [hasRun, setHasRun] = useState(false);
  const [lastStatement, setLastStatement] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [result, setResult] = useState<StatementResult | null>(null);
  const run = useMutation<StatementResult, ApiError, RunVariables>({
    mutationFn: ({ statement: text, nextToken }) =>
      partiqlApi.executeStatement({ statement: text, parameters: [], nextToken }),
    onSuccess: (page, { nextToken }) => {
      setResult(page);
      setItems((current) => (nextToken ? [...current, ...page.items] : page.items));
      // A write statement changes items that Explore items may have cached
      void queryClient.invalidateQueries({ queryKey: dynamodbKeys.all });
    },
  });
  const statementError = hasRun && !statement.trim() ? 'Enter a PartiQL statement.' : undefined;

  function runStatement(): void {
    setHasRun(true);
    const text = statement.trim();
    if (!text) {
      return;
    }
    setLastStatement(text);
    setResult(null);
    setItems([]);
    run.mutate({ statement: text });
  }

  function chooseTable(tableName: string): void {
    setSelectedTable(tableName);
    setStatement(selectAllStatement(tableName));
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
              <Button
                onClick={() => {
                  setStatement('');
                  setHasRun(false);
                }}
              >
                Clear
              </Button>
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
            {items.length === 0 && !/^\s*select\b/i.test(lastStatement) ? (
              <Alert type="success">The statement ran successfully.</Alert>
            ) : (
              <ResultsContainer
                items={items}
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
