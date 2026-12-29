import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { type ApiError, isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

interface WafQueryStateProps<Data> {
  query: UseQueryResult<Data, ApiError>;
  /** What is shown once it is there. Undefined while a form waits for a fresh state. */
  data: Data | undefined;
  /** In lower case, for example "rule group". */
  resourceLabel: string;
  name: string;
  /** The list of these resources. */
  list: { href: string; text: string };
  children: (data: Data) => ReactNode;
}

/** The loading, error and not found states of a page or panel about one WAF resource. */
export function WafQueryState<Data>({
  query,
  data,
  resourceLabel,
  name,
  list,
  children,
}: WafQueryStateProps<Data>) {
  if (isNotFound(query.error)) {
    return (
      <NotFoundState
        title={`${resourceLabel.charAt(0).toUpperCase()}${resourceLabel.slice(1)} not found`}
        message={`There is no ${resourceLabel} ${name}. It may have been deleted.`}
        backHref={list.href}
        backText={list.text}
      />
    );
  }
  if (data !== undefined) return <>{children(data)}</>;
  if (query.error && !query.isFetching) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={`the ${resourceLabel}`}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text={`Loading ${resourceLabel}`} />;
}
