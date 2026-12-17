import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

interface QueryStateProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** What is being loaded, for the loading text and the error, for example "tags". */
  resourceLabel: string;
  children: (data: Data) => ReactNode;
}

/** The loading and error states of a section or form that needs its data first. */
export function QueryState<Data>({ query, resourceLabel, children }: QueryStateProps<Data>) {
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={resourceLabel}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (query.isPending) return <LoadingState text={`Loading ${resourceLabel}`} />;
  return <>{children(query.data)}</>;
}
