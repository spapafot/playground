import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useRef, useState } from 'react';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { JsonEditor } from '../../../components/JsonEditor';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { isAuroraEngine } from '../rds-format';
import { useDbClusters } from '../rds-queries';
import { connectionsApi } from './connections-api';
import type { StatementResult } from './connections-types';
import { ConnectDialog, type QueryEditorConnection } from './query-editor/ConnectDialog';
import {
  type HistoryEntry,
  RecentQueries,
  SampleQueries,
  SavedQueries,
  SaveQueryModal,
} from './query-editor/QueryLists';
import {
  OUTPUT_TAB_ID,
  type ResultSet,
  ResultTabs,
  type StatementRow,
} from './query-editor/ResultTabs';
import { readSavedQueries, type SavedQuery, writeSavedQueries } from './query-editor/saved-queries';
import { dialectOf, splitSqlStatements } from './query-editor/sql-statements';
import './query-editor/query-editor.css';

/** The console's text for a new query tab. */
export const DEFAULT_QUERY_TEXT =
  'select * from information_schema.tables;\n# Press run and see the current database tables below';
const EDITOR_TAB_ID = 'editor';
const EDITOR_HEIGHT_PX = 260;
const MAX_HISTORY_ENTRIES = 100;

interface QueryTab {
  id: string;
  number: number;
  text: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The statement failed.';
}

function describeResult(result: StatementResult): string {
  if (result.records) {
    const count = result.records.length;
    return `${count} ${count === 1 ? 'row' : 'rows'} returned`;
  }
  const count = result.numberOfRecordsUpdated;
  return `${count} ${count === 1 ? 'row' : 'rows'} affected`;
}

/** The query editor (captured), running statements one by one through the Data API. */
export function QueryEditorPage() {
  const clusters = useDbClusters();
  const { notify } = useNotifications();
  const supportedClusters = (clusters.data ?? []).filter(
    (cluster) => isAuroraEngine(cluster.engine) && cluster.httpEndpointEnabled,
  );
  const [connection, setConnection] = useState<QueryEditorConnection | null>(null);
  const [isConnectOpen, setIsConnectOpen] = useState(true);
  const [editorTabId, setEditorTabId] = useState(EDITOR_TAB_ID);
  const nextTabNumber = useRef(2);
  const [queryTabs, setQueryTabs] = useState<QueryTab[]>([
    { id: 'query-1', number: 1, text: DEFAULT_QUERY_TEXT },
  ]);
  const [activeQueryId, setActiveQueryId] = useState('query-1');
  const [statements, setStatements] = useState<StatementRow[]>([]);
  const [resultSets, setResultSets] = useState<ResultSet[]>([]);
  const [resultTabId, setResultTabId] = useState(OUTPUT_TAB_ID);
  const [isRunning, setIsRunning] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>(readSavedQueries);
  const [isSaveOpen, setIsSaveOpen] = useState(false);
  const activeQuery = queryTabs.find((tab) => tab.id === activeQueryId) ?? queryTabs[0];

  function setQueryText(id: string, text: string): void {
    setQueryTabs((tabs) => tabs.map((tab) => (tab.id === id ? { ...tab, text } : tab)));
  }

  function addQueryTab(text = DEFAULT_QUERY_TEXT): void {
    const number = nextTabNumber.current;
    nextTabNumber.current += 1;
    const id = `query-${number}`;
    setQueryTabs((tabs) => [...tabs, { id, number, text }]);
    setActiveQueryId(id);
  }

  function closeQueryTab(id: string): void {
    const remaining = queryTabs.filter((tab) => tab.id !== id);
    if (remaining.length === 0) {
      // Closing the last tab leaves a fresh one, so there is always an editor
      setQueryTabs([]);
      addQueryTab();
      return;
    }
    setQueryTabs(remaining);
    if (activeQueryId === id) setActiveQueryId(remaining[remaining.length - 1]?.id ?? '');
  }

  function openInEditor(sql: string): void {
    if (activeQuery) setQueryText(activeQuery.id, sql);
    setEditorTabId(EDITOR_TAB_ID);
  }

  async function run(): Promise<void> {
    if (!connection || !activeQuery) return;
    const sqlStatements = splitSqlStatements(
      activeQuery.text,
      dialectOf(connection.cluster.engine),
    );
    if (sqlStatements.length === 0) {
      notify({
        type: 'info',
        content: 'There is no statement to run: the editor holds only comments.',
      });
      return;
    }
    setIsRunning(true);
    setResultTabId(OUTPUT_TAB_ID);
    setResultSets([]);
    const rows: StatementRow[] = [];
    const sets: ResultSet[] = [];
    const runEntries: HistoryEntry[] = [];
    for (const [index, sql] of sqlStatements.entries()) {
      const id = `${Date.now()}-${index}`;
      const start = new Date().toISOString();
      const startedAt = performance.now();
      const running: StatementRow = {
        id,
        start,
        statement: sql,
        status: 'running',
        response: EMPTY_VALUE,
        durationMs: null,
      };
      rows.push(running);
      setStatements([...rows]);
      let failed = false;
      try {
        const result = await connectionsApi.runStatement({
          clusterArn: connection.cluster.arn,
          secretArn: connection.secretArn,
          database: connection.database || undefined,
          sql,
        });
        rows[index] = {
          ...running,
          status: 'success',
          response: describeResult(result),
          durationMs: result.durationMs,
        };
        if (result.records) {
          sets.push({
            id: `result-${id}`,
            statement: sql,
            columns: result.columns.map((column) => column.name),
            records: result.records,
          });
        }
      } catch (error) {
        failed = true;
        rows[index] = {
          ...running,
          status: 'failed',
          response: errorMessage(error),
          durationMs: Math.round(performance.now() - startedAt),
        };
      }
      runEntries.unshift({
        id,
        start,
        database: connection.cluster.id,
        statement: sql,
        status: failed ? 'failed' : 'success',
      });
      setStatements([...rows]);
      // The console stops at the first statement that fails (convention)
      if (failed) break;
    }
    setResultSets(sets);
    setHistory((entries) => [...runEntries, ...entries].slice(0, MAX_HISTORY_ENTRIES));
    setIsRunning(false);
  }

  function saveQuery(name: string, description: string): void {
    if (!activeQuery) return;
    const query: SavedQuery = {
      id: `${Date.now()}`,
      name,
      description,
      sql: activeQuery.text,
      database: connection?.cluster.id ?? null,
      savedAt: new Date().toISOString(),
    };
    const next = [query, ...savedQueries];
    setSavedQueries(next);
    setIsSaveOpen(false);
    const isStored = writeSavedQueries(next);
    notify({
      type: isStored ? 'success' : 'warning',
      content: isStored
        ? `Saved query ${name}.`
        : `Saved query ${name} for this page only: the browser refused to store it.`,
    });
  }

  function deleteSavedQuery(id: string): void {
    const next = savedQueries.filter((query) => query.id !== id);
    setSavedQueries(next);
    writeSavedQueries(next);
  }

  const editorPanel = (
    <SpaceBetween size="l">
      <div className="rds-query-editor-toolbar">
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <Box color="text-body-secondary">
            {connection
              ? `Connected to ${connection.cluster.id}${connection.database ? ` (${connection.database})` : ''}`
              : 'Not connected'}
          </Box>
          <Button onClick={() => setIsConnectOpen(true)} disabled={clusters.isPending}>
            Change database
          </Button>
        </SpaceBetween>
      </div>
      <Tabs
        ariaLabel="Query editor tabs"
        activeTabId={activeQuery?.id}
        onChange={({ detail }) => setActiveQueryId(detail.activeTabId)}
        actions={
          <Button
            iconName="add-plus"
            variant="icon"
            ariaLabel="Add new tab"
            onClick={() => addQueryTab()}
          />
        }
        tabs={queryTabs.map((tab) => ({
          id: tab.id,
          label: `Query ${tab.number}`,
          dismissible: true,
          dismissLabel: `Close Query ${tab.number}`,
          onDismiss: () => closeQueryTab(tab.id),
          content: (
            <JsonEditor
              ariaLabel="Query Editor Textarea"
              language="sql"
              validate={false}
              height={EDITOR_HEIGHT_PX}
              value={tab.text}
              onChange={(text) => setQueryText(tab.id, text)}
            />
          ),
        }))}
      />
      <SpaceBetween direction="horizontal" size="xs">
        <DoubleClickGuard>
          <Button
            variant="primary"
            disabled={!connection}
            loading={isRunning}
            onClick={() => void run()}
          >
            Run
          </Button>
        </DoubleClickGuard>
        <Button onClick={() => setIsSaveOpen(true)}>Save</Button>
        <Button onClick={() => activeQuery && setQueryText(activeQuery.id, '')}>Clear</Button>
      </SpaceBetween>
      <ResultTabs
        statements={statements}
        resultSets={resultSets}
        activeTabId={resultTabId}
        onChange={setResultTabId}
      />
    </SpaceBetween>
  );

  return (
    <SpaceBetween size="m">
      {clusters.error && (
        <ResourceErrorAlert
          error={clusters.error}
          resourceLabel="databases"
          onRetry={() => void clusters.refetch()}
        />
      )}
      <Container>
        <Tabs
          ariaLabel="Query editor tabs"
          activeTabId={editorTabId}
          onChange={({ detail }) => setEditorTabId(detail.activeTabId)}
          tabs={[
            { id: EDITOR_TAB_ID, label: 'Editor', content: editorPanel },
            {
              id: 'recent',
              label: 'Recent',
              content: <RecentQueries entries={history} onOpen={openInEditor} />,
            },
            {
              id: 'saved',
              label: 'Saved queries',
              content: (
                <SavedQueries
                  queries={savedQueries}
                  onOpen={openInEditor}
                  onDelete={deleteSavedQuery}
                />
              ),
            },
            {
              id: 'samples',
              label: 'Sample queries',
              content: <SampleQueries onOpen={openInEditor} />,
            },
          ]}
        />
      </Container>
      {isConnectOpen && clusters.data && (
        <ConnectDialog
          clusters={supportedClusters}
          current={connection}
          onDismiss={() => setIsConnectOpen(false)}
          onConnected={(next) => {
            setConnection(next);
            setIsConnectOpen(false);
          }}
        />
      )}
      {isSaveOpen && <SaveQueryModal onDismiss={() => setIsSaveOpen(false)} onSave={saveQuery} />}
    </SpaceBetween>
  );
}
