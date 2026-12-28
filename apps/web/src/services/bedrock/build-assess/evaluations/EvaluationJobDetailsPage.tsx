import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { isMissingResource } from '../../bedrock-errors';
import { isEvaluationJobDeletable, isEvaluationJobStoppable } from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import { useEvaluationJob } from '../build-assess-queries';
import { DeleteEvaluationJobsModal } from './DeleteEvaluationJobsModal';
import { describeInferenceSource, toJobSummary } from './evaluation-job-columns';
import { EvaluationJobContent } from './EvaluationJobContent';
import { StopEvaluationJobsModal } from './StopEvaluationJobsModal';

/** The page refreshes by itself while the job runs. */
export function EvaluationJobDetailsPage() {
  const { jobArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: job, error, isPending, refetch } = useEvaluationJob(jobArn);
  const [modal, setModal] = useState<'stop' | 'delete' | null>(null);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Evaluation job not found"
        message={`Evaluation job ${jobArn} does not exist in the emulator.`}
        backHref={buildAssessPaths.evaluations}
        backText="Go to Evaluations"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="evaluation job"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !job) return <LoadingState text="Loading evaluation job" />;
    return <EvaluationJobContent job={job} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={
            job?.applicationType === 'ModelEvaluation'
              ? 'View information and results about your model evaluation job.'
              : undefined
          }
          actions={
            job && (
              <SpaceBetween direction="horizontal" size="xs">
                {isEvaluationJobStoppable(job.status) && (
                  <Button onClick={() => setModal('stop')}>Stop</Button>
                )}
                {isEvaluationJobDeletable(job.status) && (
                  <Button onClick={() => setModal('delete')}>Delete</Button>
                )}
              </SpaceBetween>
            )
          }
        >
          {job?.name ?? jobArn}
        </Header>
      }
    >
      {renderContent()}
      {modal === 'stop' && job && (
        <StopEvaluationJobsModal jobs={[job]} onDismiss={() => setModal(null)} />
      )}
      {modal === 'delete' && job && (
        <DeleteEvaluationJobsModal
          jobs={[toJobSummary(job)]}
          describeSource={describeInferenceSource}
          onDismiss={() => setModal(null)}
          onDeleted={() =>
            navigate(
              buildAssessPaths.evaluationsTab(
                job.applicationType === 'RagEvaluation' ? 'rag' : 'models',
              ),
            )
          }
        />
      )}
    </ContentLayout>
  );
}
