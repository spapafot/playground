import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { isNotFound, type ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

/** What a page shows when its resource does not exist, as the function pages do. */
export interface NotFoundTarget {
  /** The name or ID that was asked for. */
  name: string;
  backHref: string;
  backText: string;
}

interface QueryStateProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** What is being loaded, for the loading text and the error, for example "tags". */
  resourceLabel: string;
  /** Given for a page of one resource: a missing resource gets the not-found state. */
  notFound?: NotFoundTarget;
  children: (data: Data) => ReactNode;
}

export function ResourceNotFound({
  resourceLabel,
  target,
}: {
  resourceLabel: string;
  target: NotFoundTarget;
}) {
  return (
    <NotFoundState
      title={`${resourceLabel.charAt(0).toUpperCase()}${resourceLabel.slice(1)} not found`}
      message={`The ${resourceLabel} ${target.name} does not exist.`}
      backHref={target.backHref}
      backText={target.backText}
    />
  );
}

/**
 * QueryState for a form that edits what it loads: it opens with data that was read after the page
 * appeared, and keeps that state and the typed values when the data is read again.
 */
export function FormQueryState<Data>(props: QueryStateProps<Data>) {
  const openedWith = freshData(props.query);
  if (openedWith !== undefined) {
    return <OpenedForm openedWith={openedWith}>{props.children}</OpenedForm>;
  }
  if (props.query.error) return <QueryState {...props} />;
  return <LoadingState text={`Loading ${props.resourceLabel}`} />;
}

/** The loading and error states of a section that needs its data first. */
export function QueryState<Data>({
  query,
  resourceLabel,
  notFound,
  children,
}: QueryStateProps<Data>) {
  if (notFound && isNotFound(query.error)) {
    return <ResourceNotFound resourceLabel={resourceLabel} target={notFound} />;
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
  if (query.isPending) return <LoadingState text={`Loading ${resourceLabel}`} />;
  return <>{children(query.data)}</>;
}
