import type { ReactNode } from 'react';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { applicationsPaths } from '../applications-paths';
import { useAppClient } from '../applications-queries';
import type { AppClientDetail } from '../applications-types';

interface AppClientLoaderProps {
  poolId: string;
  clientId: string;
  /** Rendered once the client is loaded, so a form can start from its values. */
  children: (appClient: AppClientDetail) => ReactNode;
}

/** The loading, not found and error states the app client edit pages share. */
export function AppClientLoader({ poolId, clientId, children }: AppClientLoaderProps) {
  const { data: appClient, error, refetch } = useAppClient(poolId, clientId);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="App client not found"
        message={`The app client ${clientId} does not exist in this user pool.`}
        backHref={applicationsPaths.appClients(poolId)}
        backText="Go to App clients"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="app client" onRetry={() => void refetch()} />
    );
  }
  if (!appClient) return <LoadingState text="Loading app client" />;
  return <>{children(appClient)}</>;
}
