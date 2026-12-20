import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { ApiError } from '../../../../api/client';
import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { JsonEditor } from '../../../../components/JsonEditor';
import type { MetricSeries } from '../../../../components/MetricChart';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import {
  graphTimeWindow,
  relativeRange,
  type GraphTimeRange,
} from '../../time-range/graph-time-range';
import { GraphTimeRangeControl } from '../../time-range/GraphTimeRangeControl';
import { useMetricQueries, useMetrics } from '../metrics-queries';
import type { MetricExpressionQuery } from '../metrics-types';
import { createMetricCatalog } from './metric-catalog';
import { metricQueriesApi } from './metric-queries-api';
import {
  metricQueriesQueryKeys,
  useCreateSavedMetricQuery,
  useDeleteSavedMetricQuery,
  useSavedMetricQueries,
  useUpdateSavedMetricQuery,
} from './metric-queries-queries';
import type { MetricQueryDefinition, MetricQuerySummary } from './metric-queries-types';
import { MetricQueryResults } from './MetricQueryResults';
import { MetricsInsightsBuilder } from './MetricsInsightsBuilder';
import {
  buildInsightsSql,
  createInsightsQuery,
  validateInsightsQuery,
  type InsightsQuery,
} from './metrics-insights-sql';
import { SavedQueriesTable } from './SavedQueriesTable';
import { SaveQueryModal } from './SaveQueryModal';

type EditorMode = 'builder' | 'editor';

type OpenModal =
  | { kind: 'save'; expression: string }
  | { kind: 'rename'; id: string; path: string }
  | { kind: 'delete'; id: string; path: string }
  | null;

const DEFAULT_RANGE = relativeRange('3h');
/** GetMetricData ids start with a lower-case letter; a single series is labelled with it. */
const RESULT_ID = 'query';
/** The longest expression GetMetricData takes. */
const MAX_SQL_LENGTH = 2048;
const HTTP_CONFLICT = 409;
const SQL_TYPE = 'SQL';
const EDITOR_HEIGHT = 160;

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/** Metrics > Query Studio (built without a capture): Metrics Insights SQL with saved queries. */
export function QueryStudioPage() {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const metrics = useMetrics();
  const catalog = useMemo(() => createMetricCatalog(metrics.data ?? []), [metrics.data]);
  const savedQueries = useSavedMetricQueries();
  const createQuery = useCreateSavedMetricQuery();
  const updateQuery = useUpdateSavedMetricQuery();
  const deleteQuery = useDeleteSavedMetricQuery();
  const [mode, setMode] = useState<EditorMode>('builder');
  const [builder, setBuilder] = useState<InsightsQuery>(createInsightsQuery);
  const [editorSql, setEditorSql] = useState('');
  const [hasCheckedBuilder, setHasCheckedBuilder] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [range, setRange] = useState<GraphTimeRange>(DEFAULT_RANGE);
  const [ranSql, setRanSql] = useState<string | null>(null);
  const [ranLabel, setRanLabel] = useState('Result');
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [refusedPaths, setRefusedPaths] = useState<string[]>([]);

  // Query Studio runs Metrics Insights only, so PromQL and metric math definitions stay out
  const sqlQueries = useMemo(
    () => savedQueries.data?.filter((saved) => saved.type === SQL_TYPE),
    [savedQueries.data],
  );
  const openedQuery = sqlQueries?.find((saved) => saved.id === openedId);
  const builderErrors = hasCheckedBuilder ? validateInsightsQuery(builder) : {};
  const period = graphTimeWindow(range).period;
  const runQueries = useMemo<MetricExpressionQuery[]>(
    () => (ranSql ? [{ id: RESULT_ID, expression: ranSql, period }] : []),
    [ranSql, period],
  );
  const result = useMetricQueries(range, runQueries);

  /** The SQL to run or save, or null after showing why there is none. */
  function readSql(): string | null {
    if (mode === 'builder') {
      setHasCheckedBuilder(true);
      if (Object.keys(validateInsightsQuery(builder)).length > 0) return null;
      return buildInsightsSql(builder);
    }
    const sql = editorSql.trim();
    const error = !sql
      ? 'Enter a query.'
      : sql.length > MAX_SQL_LENGTH
        ? `Queries can have up to ${MAX_SQL_LENGTH.toLocaleString('en-US')} characters.`
        : null;
    setEditorError(error);
    return error ? null : sql;
  }

  function runSql(sql: string, label: string): void {
    setRanLabel(label);
    if (sql === ranSql) {
      void result.refetch();
      return;
    }
    setRanSql(sql);
  }

  function run(): void {
    const sql = readSql();
    if (sql === null) return;
    runSql(sql, mode === 'builder' ? `${builder.statistic}(${builder.metricName})` : 'Result');
  }

  function changeMode(next: EditorMode): void {
    // The builder can't read SQL, so only the builder's query moves to the editor
    if (next === 'editor' && mode === 'builder' && builder.namespace && builder.metricName) {
      setEditorSql(buildInsightsSql(builder));
    }
    setMode(next);
  }

  async function readDefinition(id: string): Promise<MetricQueryDefinition> {
    return queryClient.fetchQuery({
      queryKey: metricQueriesQueryKeys.query(id),
      queryFn: () => metricQueriesApi.getQuery(id),
    });
  }

  async function openSaved(saved: MetricQuerySummary): Promise<void> {
    try {
      const definition = await readDefinition(saved.id);
      setEditorSql(definition.expression);
      setEditorError(null);
      setMode('editor');
      setOpenedId(definition.id);
      runSql(definition.expression, 'Result');
    } catch (error) {
      reportError(toApiError(error), `Failed to open query ${saved.path}`);
    }
  }

  function save(): void {
    const sql = readSql();
    if (sql === null) return;
    if (!openedQuery) {
      setOpenModal({ kind: 'save', expression: sql });
      return;
    }
    const path = openedQuery.path;
    updateQuery.mutate(
      { id: openedQuery.id, input: { path, expression: sql, type: SQL_TYPE } },
      {
        onSuccess: () => notify({ type: 'success', content: `Query ${path} was saved.` }),
        onError: (error) => reportError(error, `Failed to save query ${path}`),
      },
    );
  }

  function saveAs(): void {
    const sql = readSql();
    if (sql !== null) setOpenModal({ kind: 'save', expression: sql });
  }

  function refusePath(path: string): void {
    setRefusedPaths((current) => [...current, path]);
  }

  function createSaved(path: string, expression: string): void {
    createQuery.mutate(
      { path, expression, type: SQL_TYPE },
      {
        onSuccess: (definition) => {
          notify({ type: 'success', content: `Query ${definition.path} was saved.` });
          setOpenedId(definition.id);
          setOpenModal(null);
        },
        onError: (error) => {
          if (error.status === HTTP_CONFLICT) refusePath(path);
          else reportError(error, `Failed to save query ${path}`);
        },
      },
    );
  }

  async function rename(id: string, oldPath: string, path: string): Promise<void> {
    try {
      const definition = await readDefinition(id);
      updateQuery.mutate(
        { id, input: { path, expression: definition.expression, type: SQL_TYPE } },
        {
          onSuccess: () => {
            notify({ type: 'success', content: `Query ${oldPath} was renamed to ${path}.` });
            setOpenModal(null);
          },
          onError: (error) => {
            if (error.status === HTTP_CONFLICT) refusePath(path);
            else reportError(error, `Failed to rename query ${oldPath}`);
          },
        },
      );
    } catch (error) {
      reportError(toApiError(error), `Failed to rename query ${oldPath}`);
    }
  }

  function takenPaths(ownPath?: string): string[] {
    const paths = (savedQueries.data ?? []).map((saved) => saved.path);
    return [...paths.filter((path) => path !== ownPath), ...refusedPaths];
  }

  function labelFor(series: MetricSeries): string {
    return series.label === RESULT_ID ? ranLabel : series.label;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Query your metrics with Metrics Insights SQL, graph the results and save queries to run again."
        >
          Query Studio
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container
          header={
            <Header
              variant="h2"
              description={openedQuery ? `Saved query: ${openedQuery.path}` : undefined}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  {openedQuery && <Button onClick={saveAs}>Save as new query</Button>}
                  <Button loading={updateQuery.isPending && !openModal} onClick={save}>
                    Save
                  </Button>
                  <Button variant="primary" onClick={run}>
                    Run
                  </Button>
                </SpaceBetween>
              }
            >
              Metrics Insights query
            </Header>
          }
        >
          <SpaceBetween size="l">
            <SegmentedControl
              label="Query mode"
              selectedId={mode}
              options={[
                { id: 'builder', text: 'Builder' },
                { id: 'editor', text: 'Editor' },
              ]}
              onChange={({ detail }) => changeMode(detail.selectedId as EditorMode)}
            />
            {mode === 'builder' ? (
              <SpaceBetween size="m">
                <MetricsInsightsBuilder
                  query={builder}
                  onChange={setBuilder}
                  errors={builderErrors}
                  catalog={catalog}
                  isLoadingMetrics={metrics.isPending}
                />
                {builder.namespace !== '' && builder.metricName !== '' && (
                  <FormField label="SQL">
                    <Box variant="code">{buildInsightsSql(builder)}</Box>
                  </FormField>
                )}
              </SpaceBetween>
            ) : (
              <FormField
                label="SQL query"
                description='A Metrics Insights SELECT statement, for example SELECT AVG(CPUUtilization) FROM "AWS/EC2" GROUP BY InstanceId.'
                errorText={editorError}
              >
                <JsonEditor
                  value={editorSql}
                  language="sql"
                  ariaLabel="SQL query"
                  height={EDITOR_HEIGHT}
                  onChange={(value) => {
                    setEditorSql(value);
                    setEditorError(null);
                  }}
                />
              </FormField>
            )}
          </SpaceBetween>
        </Container>

        <Container
          header={
            <Header
              variant="h2"
              actions={<GraphTimeRangeControl value={range} onChange={setRange} />}
            >
              Query results
            </Header>
          }
        >
          {ranSql ? (
            <MetricQueryResults result={result} labelFor={labelFor} chartLabel="Query results" />
          ) : (
            <Box textAlign="center" color="text-body-secondary">
              Run a query to see its results.
            </Box>
          )}
        </Container>

        <SavedQueriesTable
          query={{ ...savedQueries, data: sqlQueries }}
          openedId={openedId}
          onOpen={(saved) => void openSaved(saved)}
          onRename={(saved) => setOpenModal({ kind: 'rename', id: saved.id, path: saved.path })}
          onDelete={(saved) => setOpenModal({ kind: 'delete', id: saved.id, path: saved.path })}
        />
      </SpaceBetween>

      {openModal?.kind === 'save' && (
        <SaveQueryModal
          title="Save query"
          submitLabel="Save query"
          initialPath=""
          takenPaths={takenPaths()}
          isSubmitting={createQuery.isPending}
          onSubmit={(path) => createSaved(path, openModal.expression)}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'rename' && (
        <SaveQueryModal
          title="Rename query"
          submitLabel="Rename"
          initialPath={openModal.path}
          takenPaths={takenPaths(openModal.path)}
          isSubmitting={updateQuery.isPending}
          onSubmit={(path) => void rename(openModal.id, openModal.path, path)}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="saved query"
          name={openModal.path}
          deletion={deleteQuery}
          variables={openModal.id}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => {
            if (openModal.id === openedId) setOpenedId(null);
          }}
        />
      )}
    </ContentLayout>
  );
}
