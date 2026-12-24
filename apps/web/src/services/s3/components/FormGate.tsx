import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { QueryGate } from './QueryGate';

interface FormGateProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** What is loaded, for example "access control list". */
  resourceLabel: string;
  /** Reload reads the data again, for a save that was refused; undefined when that failed. */
  children: (data: Data, reload: () => Promise<Data | undefined>) => ReactNode;
}

/**
 * A QueryGate for a form. It waits for data that was read after the form opened and keeps it from
 * then on: a later read, or one that fails, must not change or close an open form.
 */
export function FormGate<Data>({ query, resourceLabel, children }: FormGateProps<Data>) {
  const [opened, setOpened] = useState<Data>();
  const current = freshData(query);
  if (opened === undefined && current !== undefined) setOpened(current);

  async function reload(): Promise<Data | undefined> {
    const { data, isError } = await query.refetch();
    return isError ? undefined : data;
  }

  if (opened !== undefined) return <>{children(opened, reload)}</>;
  return (
    <QueryGate query={query} resourceLabel={resourceLabel} isFresh>
      {() => null}
    </QueryGate>
  );
}
