import type { ReactNode } from 'react';

import { NotFoundState } from '../../../../components/NotFoundState';
import { EditFormLoader } from '../../EditFormLoader';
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
  return (
    <EditFormLoader
      query={useAppClient(poolId, clientId)}
      resourceLabel="app client"
      notFound={
        <NotFoundState
          title="App client not found"
          message={`The app client ${clientId} does not exist in this user pool.`}
          backHref={applicationsPaths.appClients(poolId)}
          backText="Go to App clients"
        />
      }
    >
      {children}
    </EditFormLoader>
  );
}
