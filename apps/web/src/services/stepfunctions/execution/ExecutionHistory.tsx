import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { PaneLayout } from '../../../components/PaneLayout';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { usePanes } from '../../../components/use-panes';
import { EventsTable } from './EventsTable';
import type { StateRuns } from './state-runs';
import { StepDetails } from './StepDetails';
import type { StepRow } from './step-rows';
import { StepsTable } from './StepsTable';
import type { ExecutionHistoryState } from './use-execution-history';

import './execution.css';

/** Both panes need this width. A narrower page shows one below the other instead. */
const MIN_WIDTH_PX = 640;
const TABLE_SHARE = 0.45;

interface ExecutionHistoryProps {
  history: ExecutionHistoryState;
  rows: readonly StepRow[];
  runByEventId: StateRuns['runByEventId'];
  start: string | null;
  /** The definition that the execution runs, or undefined until it is loaded. */
  definition: string | undefined;
  selectedId: number | null;
  onSelect: (id: number) => void;
}

/** The "Table view" of the states with the details of one of them, and the table of the events. */
export function ExecutionHistory({
  history,
  rows,
  runByEventId,
  start,
  definition,
  selectedId,
  onSelect,
}: ExecutionHistoryProps) {
  const { events, query, hasMore } = history;
  const panes = usePanes(MIN_WIDTH_PX, 'main-only');
  const isNarrow = panes.display !== 'all';
  const isLoading = query.isPending;
  const stepDetails = (
    <StepDetails
      // Another step starts with its first tab and closed events
      key={selectedId}
      row={rows.find(({ id }) => id === selectedId)}
      definition={definition}
    />
  );
  const loadMore = hasMore && (
    <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
      Load more events
    </Button>
  );
  return (
    <SpaceBetween size="l">
      {query.error && (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel="events"
          onRetry={() => void query.refetch()}
        />
      )}
      {hasMore && (
        <Alert type="info" action={loadMore}>
          The steps and events below are from the first {events.length} events. Load more to see how
          the execution went on.
        </Alert>
      )}
      <div className="sfn-steps">
        <PaneLayout
          panelPosition="side-end"
          panelShare={1 - TABLE_SHARE}
          display={panes.display}
          width={panes.width}
          onWidthChange={panes.onWidthChange}
          resizeLabel="Resize the step details"
          main={
            <div className="pane">
              <div className="pane__body">
                <StepsTable
                  rows={rows}
                  selectedId={selectedId}
                  onSelect={onSelect}
                  isLoading={isLoading}
                />
              </div>
            </div>
          }
          panel={
            <div className="pane pane--divided">
              <div className="pane__body">{!isNarrow && stepDetails}</div>
            </div>
          }
        />
      </div>
      {isNarrow && <div>{stepDetails}</div>}
      <EventsTable
        events={events}
        runByEventId={runByEventId}
        start={start}
        isLoading={isLoading}
        hasMore={hasMore}
        footer={loadMore && <Box textAlign="center">{loadMore}</Box>}
      />
    </SpaceBetween>
  );
}
