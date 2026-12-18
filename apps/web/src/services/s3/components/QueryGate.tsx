import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

interface QueryGateProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** What is loaded, for example "bucket permissions". */
  resourceLabel: string;
  children: (data: Data) => ReactNode;
}

/** Loading and error states of one query, then the content that needs its data. */
export function QueryGate<Data>({ query, resourceLabel, children }: QueryGateProps<Data>) {
  if (query.isPending) {
    return <LoadingState text={`Loading ${resourceLabel}`} />;
  }
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={resourceLabel}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <>{children(query.data as Data)}</>;
}
