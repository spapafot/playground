import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { apigatewayPaths } from '../apigateway-paths';
import { useRestStage } from './rest-stages-queries';
import type { RestStageDetail } from './rest-stages-types';

export interface LoadedStage {
  apiId: string;
  /** As it was when the form was opened. */
  stage: RestStageDetail;
}

/** Loads the stage of a stage form page, with its loading, error and not-found states. */
export function StageLoader({ children }: { children: (loaded: LoadedStage) => ReactNode }) {
  const { apiId = '', stageName = '' } = useParams();
  const query = useRestStage(apiId, stageName);
  const { error, refetch } = query;
  const openedWith = freshData(query);

  // A later read that fails leaves the form and what the user typed
  if (openedWith) {
    return <OpenedForm openedWith={openedWith}>{(stage) => children({ apiId, stage })}</OpenedForm>;
  }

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
  return <LoadingState text="Loading stage" />;
}
