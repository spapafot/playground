import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { type ApiError, isNotFound } from '../../api/client';
import { freshData } from '../../api/fresh-data';
import { LoadingState } from '../../components/LoadingState';
import { OpenedForm } from '../../components/OpenedForm';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';

interface EditFormLoaderProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** What is loaded, for the loading text and the error, for example "app client". */
  resourceLabel: string;
  /** Shown when the resource does not exist. */
  notFound?: ReactNode;
  children: (opened: Data) => ReactNode;
}

/**
 * The loading, not-found and error states of an edit form. The form opens with data that was read
 * after the page appeared, and keeps that state when the data is read again: its save is the
 * difference to what the user saw.
 */
export function EditFormLoader<Data>({
  query,
  resourceLabel,
  notFound,
  children,
}: EditFormLoaderProps<Data>) {
  const openedWith = freshData(query);
  if (openedWith !== undefined) return <OpenedForm openedWith={openedWith}>{children}</OpenedForm>;
  if (notFound && isNotFound(query.error)) return <>{notFound}</>;
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={resourceLabel}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text={`Loading ${resourceLabel}`} />;
}
