import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { type ApiError, isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

interface LoadedResourceProps<Resource extends object> {
  query: UseQueryResult<Resource, ApiError>;
  /** For the messages, for example "key group". */
  label: string;
  /** What the address calls the resource. */
  id: string;
  /** The list of these resources. */
  backHref: string;
  backText: string;
  /** For a form: waits for a fresh read, and then keeps the resource as it was at that moment. */
  isForm?: boolean;
  /**
   * For a page that can have unsaved input. Once its resource is gone, it gets the "not found"
   * state in place of being replaced by it, and shows that when there is no input to keep.
   */
  keepsInput?: boolean;
  children: (resource: Resource, notFound: ReactNode) => ReactNode;
}

/** The resource of the address, or what the page shows while there is none. */
export function LoadedResource<Resource extends object>({
  query,
  label,
  id,
  backHref,
  backText,
  isForm = false,
  keepsInput = false,
  children,
}: LoadedResourceProps<Resource>) {
  const { error, refetch } = query;
  const resource = isForm ? freshData(query) : query.data;

  const notFound = isNotFound(error) ? (
    <NotFoundState
      title={`${label.charAt(0).toUpperCase()}${label.slice(1)} not found`}
      message={`The ${label} ${id} does not exist.`}
      backHref={backHref}
      backText={backText}
    />
  ) : null;
  if (notFound && !(keepsInput && resource)) return notFound;
  if (error && !resource) {
    return (
      <ResourceErrorAlert error={error} resourceLabel={label} onRetry={() => void refetch()} />
    );
  }
  if (!resource) return <LoadingState text={`Loading ${label}`} />;
  if (!isForm) return children(resource, notFound);
  return <OpenedForm openedWith={resource}>{(opened) => children(opened, null)}</OpenedForm>;
}
