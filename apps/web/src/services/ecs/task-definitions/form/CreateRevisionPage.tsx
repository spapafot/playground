import { useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { ecsPaths } from '../../ecs-paths';
import { formatRevisionName } from '../task-definitions-format';
import { useRevision } from '../task-definitions-queries';
import type { TaskDefinitionDetail } from '../task-definitions-types';
import { fromTaskDefinition, toRegistrableJson } from './task-definition-form-model';
import { TaskDefinitionForm } from './TaskDefinitionForm';
import { TaskDefinitionJsonForm } from './TaskDefinitionJsonForm';

function RevisionForm({
  detail,
  isJson,
  cancelHref,
}: {
  detail: TaskDefinitionDetail;
  isJson: boolean;
  cancelHref: string;
}) {
  if (isJson) {
    return (
      <TaskDefinitionJsonForm
        title="Create new revision with JSON"
        initialText={JSON.stringify(toRegistrableJson(detail.taskDefinition, detail.tags), null, 2)}
        cancelHref={cancelHref}
      />
    );
  }
  return (
    <TaskDefinitionForm
      title="Create new revision"
      initialValues={fromTaskDefinition(detail.taskDefinition, detail.tags)}
      isFamilyReadOnly
      cancelHref={cancelHref}
    />
  );
}

/** Create new revision (built without a capture): the create form prefilled from a revision. */
export function CreateRevisionPage() {
  const { family = '', revision: revisionParam = '' } = useParams();
  const [searchParams] = useSearchParams();
  const revision = Number(revisionParam);
  const isValidRevision = Number.isInteger(revision) && revision > 0;
  const detail = useRevision(family, revision, { enabled: isValidRevision });
  const cancelHref = ecsPaths.revision(family, revisionParam);

  if (!isValidRevision || isNotFound(detail.error)) {
    return (
      <NotFoundState
        title="Task definition not found"
        message={`The task definition ${formatRevisionName(family, revisionParam)} does not exist.`}
        backHref={ecsPaths.taskDefinitions}
        backText="View task definitions"
      />
    );
  }
  if (detail.error) {
    return (
      <ResourceErrorAlert
        error={detail.error}
        resourceLabel="task definition"
        onRetry={() => void detail.refetch()}
      />
    );
  }
  if (!detail.data) return <LoadingState text="Loading task definition" />;
  return (
    <RevisionForm
      // Another revision starts a fresh form; a refetch of this one keeps the user's changes
      key={`${family}:${revision}`}
      detail={detail.data}
      isJson={searchParams.get('mode') === 'json'}
      cancelHref={cancelHref}
    />
  );
}
