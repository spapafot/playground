import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { useLogGroups } from '../logs-queries';
import {
  cleanQueryErrorMessage,
  isQueryRunning,
  planRun,
  type QueryTab,
  type QueryTabChanges,
  toQueryWindow,
} from './insights-model';
import { useQueryResults, useStartQuery, useStopQuery } from './insights-queries';
import type { QueryResult } from './insights-types';
import { logGroupsInScope, namePrefixError } from './query-commands';

export interface QueryRun {
  /** Runs `queryText` over the tab's scope; `changes` go into the tab with it. */
  run: (queryText: string, changes?: QueryTabChanges) => void;
  isRunning: boolean;
  /** "All log groups" needs the list; a selection or a SOURCE query does not. */
  isWaitingForLogGroups: boolean;
  results: UseQueryResult<QueryResult, ApiError>;
  stopQuery: UseMutationResult<void, ApiError, string>;
}

/** Starting a tab's query over its log groups and time range, and polling its results. */
export function useQueryRun(tab: QueryTab, onChange: (changes: QueryTabChanges) => void): QueryRun {
  const logGroups = useLogGroups();
  const startQuery = useStartQuery();
  const stopQuery = useStopQuery();
  const results = useQueryResults(tab.queryId);
  const isRunning =
    startQuery.isPending ||
    (tab.queryId !== null && !results.error && isQueryRunning(results.data?.status));
  const isWaitingForLogGroups = logGroups.isPending && tab.logGroupNames.length === 0;

  function run(queryText: string, changes: QueryTabChanges = {}): void {
    if (isRunning || isWaitingForLogGroups) return;
    const prefixError = tab.namePrefixText === null ? null : namePrefixError(tab.namePrefixText);
    if (prefixError !== null) {
      onChange({ ...changes, runError: prefixError });
      return;
    }
    const groupsInScope = logGroupsInScope(logGroups.data ?? [], tab.logClass, tab.namePrefixText);
    if (tab.namePrefixText !== null && groupsInScope.length === 0) {
      onChange({
        ...changes,
        runError: 'No log group of this log class starts with these prefixes.',
      });
      return;
    }
    const plan = planRun({
      queryText,
      selectedLogGroupNames: tab.logGroupNames,
      allLogGroupNames: groupsInScope.map((group) => group.name),
    });
    if ('error' in plan) {
      onChange({ ...changes, runError: plan.error });
      return;
    }
    onChange({ ...changes, runError: null });
    startQuery.mutate(
      {
        queryString: queryText,
        logGroupNames: plan.logGroupNames,
        ...toQueryWindow(tab.rangeId, Date.now(), tab.customRange),
      },
      {
        onSuccess: (queryId) => onChange({ queryId, ranQueryText: queryText }),
        onError: (error) =>
          onChange({ queryId: null, runError: cleanQueryErrorMessage(error.message) }),
      },
    );
  }

  return { run, isRunning, isWaitingForLogGroups, results, stopQuery };
}
