import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { isNotFound, type ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

export interface ResourceGuardProps<Resource> {
  /** Singular and lower case, for example "access point". */
  resourceType: string;
  resourceName: string;
  query: Pick<UseQueryResult<Resource, ApiError>, 'data' | 'error' | 'refetch'>;
  /** The list that the "not found" state leads back to. */
  listPath: string;
  listText: string;
  children: (resource: Resource) => ReactNode;
}

/** Renders a resource's page once it is loaded, and says so when it does not exist. */
export function ResourceGuard<Resource>({
  resourceType,
  resourceName,
  query,
  listPath,
  listText,
  children,
}: ResourceGuardProps<Resource>) {
  const { data, error, refetch } = query;

  if (error && isNotFound(error)) {
    return (
      <NotFoundState
        title={`${resourceType.charAt(0).toUpperCase()}${resourceType.slice(1)} not found`}
        message={`The ${resourceType} "${resourceName}" does not exist in the emulator.`}
        backHref={listPath}
        backText={listText}
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel={resourceType}
        onRetry={() => void refetch()}
      />
    );
  }
  if (data === undefined) {
    return <LoadingState text={`Loading ${resourceType}`} />;
  }
  return <>{children(data)}</>;
}
