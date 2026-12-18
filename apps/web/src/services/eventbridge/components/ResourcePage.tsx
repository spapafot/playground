import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { type ApiError, isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

interface ResourcePageProps<Resource> {
  /** In lower case and singular, for example "pipe". */
  resourceType: string;
  name: string;
  query: UseQueryResult<Resource, ApiError>;
  backHref: string;
  backText: string;
  /**
   * The header buttons, shown once the resource is loaded. Wrap several in a SpaceBetween: a
   * SpaceBetween here would not space the children of a fragment.
   */
  renderActions?: (resource: Resource) => ReactNode;
  children: (resource: Resource) => ReactNode;
}

/** The details page of one resource, with its loading, error and not found states. */
export function ResourcePage<Resource>({
  resourceType,
  name,
  query,
  backHref,
  backText,
  renderActions,
  children,
}: ResourcePageProps<Resource>) {
  const { data: resource, error, isPending, refetch } = query;

  if (isNotFound(error)) {
    const label = `${resourceType.charAt(0).toUpperCase()}${resourceType.slice(1)}`;
    return (
      <NotFoundState
        title={`${label} not found`}
        message={`The ${resourceType} ${name} doesn't exist.`}
        backHref={backHref}
        backText={backText}
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={resource && renderActions?.(resource)}>
          {name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel={resourceType}
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text={`Loading ${resourceType}`} />}
        {resource && children(resource)}
      </SpaceBetween>
    </ContentLayout>
  );
}
