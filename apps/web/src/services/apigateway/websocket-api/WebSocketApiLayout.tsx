import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DeleteApisModal } from '../apis/DeleteApisModal';
import { apigatewayPaths } from '../apigateway-paths';
import { useWebSocketApi } from './websocket-queries';
import type { WebSocketApiDetail } from './websocket-types';

/** The API's own nav link points at its bare path, which opens Routes. */
export function WebSocketApiRedirect() {
  const apiId = useParams().apiId ?? '';
  return <Navigate to={apigatewayPaths.webSocketRoutes(apiId)} replace />;
}

interface WebSocketApiLayoutProps {
  apiId: string;
  children: (api: WebSocketApiDetail | undefined) => ReactNode;
}

/** Built without a capture: the header and "Delete API" shared by the WebSocket API pages. */
export function WebSocketApiLayout({ apiId, children }: WebSocketApiLayoutProps) {
  const navigate = useNavigate();
  const { data: api, error, refetch } = useWebSocketApi(apiId);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="API not found"
        message={`The WebSocket API ${apiId} does not exist or was deleted.`}
        backHref={apigatewayPaths.apis}
        backText="Back to APIs"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={api?.description ?? undefined}
          actions={<Button onClick={() => setIsDeleteOpen(true)}>Delete API</Button>}
        >
          {api?.name ?? apiId}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="API" onRetry={() => void refetch()} />
        )}
        {children(api)}
      </SpaceBetween>
      {isDeleteOpen && (
        <DeleteApisModal
          apis={[{ id: apiId, name: api?.name ?? apiId, protocol: 'WEBSOCKET' }]}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(apigatewayPaths.apis)}
        />
      )}
    </ContentLayout>
  );
}
