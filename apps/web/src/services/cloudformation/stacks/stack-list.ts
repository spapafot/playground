import { useCollection } from '@cloudscape-design/collection-hooks';
import { type ReactNode, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import type { StackSummary } from '../cloudformation-types';
import { matchesStatusFilter, STATUS_FILTER_LABELS, type StatusFilter } from '../stack-status';

export const STATUS_SEARCH_PARAM = 'status';
export const NESTED_SEARCH_PARAM = 'nested';
const HIDES_NESTED = 'false';
const DEFAULT_STATUS_FILTER: StatusFilter = 'active';

export interface StackListFilters {
  status: StatusFilter;
  showsNested: boolean;
  setStatus: (status: StatusFilter) => void;
  setShowsNested: (showsNested: boolean) => void;
  /** Puts the filters into a link, so that the list beside an open stack shows the same stacks. */
  keepIn: (path: string) => string;
}

function isStatusFilter(value: string | null): value is StatusFilter {
  return value !== null && Object.hasOwn(STATUS_FILTER_LABELS, value);
}

/** The filters of the list are in the address: the list and the page of a stack share them. */
export function useStackListFilters(): StackListFilters {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get(STATUS_SEARCH_PARAM);

  function setParam(name: string, value: string | null): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === null) next.delete(name);
        else next.set(name, value);
        return next;
      },
      { replace: true },
    );
  }

  return {
    status: isStatusFilter(statusParam) ? statusParam : DEFAULT_STATUS_FILTER,
    showsNested: searchParams.get(NESTED_SEARCH_PARAM) !== HIDES_NESTED,
    setStatus: (status) =>
      setParam(STATUS_SEARCH_PARAM, status === DEFAULT_STATUS_FILTER ? null : status),
    setShowsNested: (showsNested) =>
      setParam(NESTED_SEARCH_PARAM, showsNested ? null : HIDES_NESTED),
    keepIn: (path) => {
      const [pathname = '', query] = path.split('?');
      const next = new URLSearchParams(query);
      for (const name of [STATUS_SEARCH_PARAM, NESTED_SEARCH_PARAM]) {
        const value = searchParams.get(name);
        if (value !== null) next.set(name, value);
      }
      const text = next.toString();
      return text ? `${pathname}?${text}` : pathname;
    },
  };
}

export function byCreatedTime(first: StackSummary, second: StackSummary): number {
  return (
    (first.createdTime ?? '').localeCompare(second.createdTime ?? '') ||
    first.id.localeCompare(second.id)
  );
}

/** The stacks that the filters let through, newest first until the user sorts them otherwise. */
export function useStackCollection(
  stacks: readonly StackSummary[],
  { status, showsNested }: Pick<StackListFilters, 'status' | 'showsNested'>,
  states: { empty: ReactNode; noMatch: ReactNode },
) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const collection = useCollection(
    stacks.filter(
      (stack) =>
        matchesStatusFilter(stack.status, status) && (showsNested || stack.parentId === null),
    ),
    {
      filtering: {
        filteringFunction: ({ name }, text) =>
          name.toLowerCase().includes(text.trim().toLowerCase()),
        ...states,
      },
      pagination: { pageSize },
      sorting: {
        defaultState: {
          sortingColumn: { sortingField: 'createdTime', sortingComparator: byCreatedTime },
          isDescending: true,
        },
      },
      selection: { trackBy: 'id' },
    },
  );
  return { ...collection, pageSize, setPageSize };
}
