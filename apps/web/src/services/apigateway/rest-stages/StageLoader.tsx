import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useRestStage } from './rest-stages-queries';
import type { RestStageDetail } from './rest-stages-types';

export interface LoadedStage {
  apiId: string;
  stage: RestStageDetail;
}

/** Loads the stage of a stage form page, with its loading, error and not-found states. */
export function StageLoader({ children }: { children: (loaded: LoadedStage) => ReactNode }) {
  const { apiId = '', stageName = '' } = useParams();
  const { data: stage, error, isPending, refetch } = useRestStage(apiId, stageName);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Stage not found"
        message={`The stage ${stageName} does not exist in this API.`}
        backHref={apigatewayPaths.restStages(apiId)}
        backText="Back to stages"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="stage" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading stage" />;
  return children({ apiId, stage });
}
