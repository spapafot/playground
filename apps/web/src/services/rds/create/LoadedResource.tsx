import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { type ApiError, isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

interface LoadedResourceProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** For example "DB instance": "Loading DB instance", "DB instance not found". */
  noun: string;
  id: string;
  backHref: string;
  backText: string;
  children: (data: NonNullable<Data>) => ReactNode;
}

/**
 * The loading, not found and error states of a page that edits one resource; renders the form
 * once the resource was read again, so the form starts from its current values.
 */
export function LoadedResource<Data>({
  query,
  noun,
  id,
  backHref,
  backText,
  children,
}: LoadedResourceProps<Data>) {
  const data = freshData(query);
  if (query.error && !data) {
    if (isNotFound(query.error)) {
      return (
        <NotFoundState
          title={`${noun.charAt(0).toUpperCase()}${noun.slice(1)} not found`}
          message={`The ${noun} ${id} does not exist in this Region.`}
          backHref={backHref}
          backText={backText}
        />
      );
    }
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={noun}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!data) return <LoadingState text={`Loading ${noun}`} />;
  return <>{children(data)}</>;
}
