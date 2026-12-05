import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useRestApi } from '../apigateway-queries';
import type { RestApiDetail } from '../apigateway-types';
import { DeleteRestApiModal } from './DeleteRestApiModal';
import { DeployApiModal } from './DeployApiModal';

export interface RestApiPageContext {
  api: RestApiDetail | undefined;
  openDeployDialog: () => void;
}

interface RestApiLayoutProps {
  apiId: string;
  children: (context: RestApiPageContext) => ReactNode;
}

/** The API's own nav link points at its bare path, which opens Resources as the console does. */
export function RestApiRedirect() {
  const apiId = useParams().apiId ?? '';
  return <Navigate to={apigatewayPaths.restResources(apiId)} replace />;
}

/**
 * Header and actions shared by the REST API pages. The API's pages are in the side
 * navigation.
 */
export function RestApiLayout({ apiId, children }: RestApiLayoutProps) {
  const navigate = useNavigate();
  const { data: api, error, refetch } = useRestApi(apiId);
  const [isDeployOpen, setIsDeployOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="API not found"
        message={`The REST API ${apiId} does not exist or was deleted.`}
        backHref={apigatewayPaths.apis}
        backText="Back to APIs"
      />
    );
  }

  const apiName = api?.name ?? apiId;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={api?.description ?? undefined}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setIsDeleteOpen(true)}>Delete API</Button>
              <Button variant="primary" onClick={() => setIsDeployOpen(true)}>
                Deploy API
              </Button>
            </SpaceBetween>
          }
        >
          {apiName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="API" onRetry={() => void refetch()} />
        )}
        {children({ api, openDeployDialog: () => setIsDeployOpen(true) })}
      </SpaceBetween>
      {isDeployOpen && <DeployApiModal apiId={apiId} onDismiss={() => setIsDeployOpen(false)} />}
      {isDeleteOpen && (
        <DeleteRestApiModal
          apiId={apiId}
          apiName={apiName}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(apigatewayPaths.apis)}
        />
      )}
    </ContentLayout>
  );
}
