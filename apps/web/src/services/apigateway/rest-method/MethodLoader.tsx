import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useRestMethod, useRestResources } from '../apigateway-queries';
import type { RestMethodDetail } from '../apigateway-types';
import type { MethodKey } from './rest-method-types';

export interface LoadedMethod {
  methodKey: MethodKey;
  method: RestMethodDetail;
  /** The resource path, for example /pets/{id}. */
  path: string;
}

/** The method key of a route below .../resources/:resourceId/methods/:httpMethod. */
export function useMethodKey(): MethodKey {
  const { apiId = '', resourceId = '', httpMethod = '' } = useParams();
  return { apiId, resourceId, httpMethod };
}

/** Loads the method of the route and shows its loading, error and not-found states. */
export function MethodLoader({ children }: { children: (loaded: LoadedMethod) => ReactNode }) {
  const key = useMethodKey();
  const { apiId, resourceId, httpMethod } = key;
  const { data: method, error, isPending, refetch } = useRestMethod(apiId, resourceId, httpMethod);
  const resources = useRestResources(apiId);
  const path = resources.data?.find((resource) => resource.id === resourceId)?.path ?? resourceId;

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Method not found"
        message={`The resource ${path} has no ${httpMethod} method.`}
        backHref={apigatewayPaths.restResource(apiId, resourceId)}
        backText="Back to the resource"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="method" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading method" />;
  return <>{children({ methodKey: key, method, path })}</>;
}

/** The method page with one of its tabs open, where the edit forms return to. */
export function methodTabHref(key: MethodKey, tab: string): string {
  return `${apigatewayPaths.restMethod(key.apiId, key.resourceId, key.httpMethod)}?tab=${tab}`;
}
