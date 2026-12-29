import { useMemo } from 'react';

import { useExecutionEvents } from '../stepfunctions-queries';
import type { ExecutionEvent } from '../stepfunctions-types';
import { collectStateRuns, countTransitions, type StateRuns } from './state-runs';

export interface ExecutionHistoryState extends StateRuns {
  query: ReturnType<typeof useExecutionEvents>;
  /** The loaded events, from the first one on. */
  events: ExecutionEvent[];
  hasMore: boolean;
  /** Null while not all events are loaded. */
  transitionCount: number | null;
}

/** The events of an execution as far as they are loaded, with the states that they tell about. */
export function useExecutionHistory(
  stateMachineName: string,
  executionName: string,
  isExecutionRunning: boolean,
): ExecutionHistoryState {
  const query = useExecutionEvents(stateMachineName, executionName, isExecutionRunning);
  const { data, hasNextPage } = query;
  const loaded = useMemo(() => {
    const events = data?.pages.flatMap((page) => page.events) ?? [];
    return { events, ...collectStateRuns(events), transitions: countTransitions(events) };
  }, [data]);
  const { transitions, ...rest } = loaded;
  return {
    ...rest,
    query,
    hasMore: hasNextPage,
    transitionCount: data && !hasNextPage ? transitions : null,
  };
}
