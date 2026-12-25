import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

interface QueryGateProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** What is loaded, for example "bucket permissions". */
  resourceLabel: string;
  /** Waits until the data was read again after the page opened, for a page that edits it. */
  isFresh?: boolean;
  children: (data: Data) => ReactNode;
}

/** Loading and error states of one query, then the content that needs its data. */
export function QueryGate<Data>({
  query,
  resourceLabel,
  isFresh = false,
  children,
}: QueryGateProps<Data>) {
  if (query.isPending || (isFresh && !query.isFetchedAfterMount)) {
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
