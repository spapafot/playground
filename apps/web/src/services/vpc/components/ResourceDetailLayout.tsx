import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { isMissingResource } from './missing-resource';

interface ResourceDetailLayoutProps<Resource> {
  /** The ID from the URL, which is also the page's heading. */
  id: string;
  /** In running text, for example "NAT gateway". */
  resourceType: string;
  query: {
    data: Resource | undefined;
    error: ApiError | null;
    isPending: boolean;
    refetch: () => Promise<unknown>;
  };
  listHref: string;
  /** The list's title, for example "NAT gateways". */
  listTitle: string;
  heading?: string;
  actions?: ReactNode;
  children: (resource: Resource) => ReactNode;
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** A details page or a form about one resource: heading, not-found, error and loading states. */
export function ResourceDetailLayout<Resource>({
  id,
  resourceType,
  query,
  listHref,
  listTitle,
  heading = id,
  actions,
  children,
}: ResourceDetailLayoutProps<Resource>) {
  const { data, error, isPending, refetch } = query;
  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title={`${capitalize(resourceType)} not found`}
        message={`The ${resourceType} ${id} does not exist in this Region.`}
        backHref={listHref}
        backText={`Back to ${listTitle}`}
      />
    );
  }
  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={actions}>
          {heading}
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
        {data !== undefined && children(data)}
      </SpaceBetween>
    </ContentLayout>
  );
}
