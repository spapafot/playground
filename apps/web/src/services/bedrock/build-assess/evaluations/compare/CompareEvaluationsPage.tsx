import Alert from '@cloudscape-design/components/alert';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useSearchParams } from 'react-router-dom';

import { LoadingState } from '../../../../../components/LoadingState';
import { NotFoundState } from '../../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../../components/RouterLink';
import { isMissingResource } from '../../../bedrock-errors';
import { buildAssessPaths, readComparedJobs } from '../../build-assess-paths';
import { useEvaluationJob, useEvaluationReport } from '../../build-assess-queries';
import { ComparedEvaluations } from './ComparedEvaluations';
import { MetricsComparison } from './MetricsComparison';

function Comparison({ firstArn, secondArn }: { firstArn: string; secondArn: string }) {
  const firstJob = useEvaluationJob(firstArn);
  const secondJob = useEvaluationJob(secondArn);
  const firstReport = useEvaluationReport(firstArn);
  const secondReport = useEvaluationReport(secondArn);
  const missingJob = [firstJob, secondJob].findIndex(({ error }) => isMissingResource(error));
  if (missingJob >= 0) {
    return (
      <NotFoundState
        title="Evaluation job not found"
        message={`Evaluation job ${missingJob === 0 ? firstArn : secondArn} does not exist in the emulator.`}
        backHref={buildAssessPaths.evaluations}
        backText="Go to Evaluations"
      />
    );
  }
  const failed = [firstJob, secondJob, firstReport, secondReport].find(({ error }) => error);
  if (failed?.error) {
    return (
      <ResourceErrorAlert
        error={failed.error}
        resourceLabel="evaluation results"
        onRetry={() => void failed.refetch()}
      />
    );
  }
  if (!firstJob.data || !secondJob.data || !firstReport.data || !secondReport.data) {
    return <LoadingState text="Loading the evaluations" />;
  }
  return (
    <SpaceBetween size="l">
      <ComparedEvaluations jobs={[firstJob.data, secondJob.data]} />
      <MetricsComparison
        firstName={firstJob.data.name}
        secondName={secondJob.data.name}
        firstReport={firstReport.data}
        secondReport={secondReport.data}
      />
    </SpaceBetween>
  );
}

/** Two evaluations side by side. Built without a capture. */
export function CompareEvaluationsPage() {
  const [searchParams] = useSearchParams();
  const [firstArn, secondArn, ...others] = readComparedJobs(searchParams);
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Compare the average scores of two evaluations, metric by metric."
        >
          Compare evaluations
        </Header>
      }
    >
      {firstArn && secondArn && others.length === 0 ? (
        <Comparison firstArn={firstArn} secondArn={secondArn} />
      ) : (
        <Alert type="info" header="Choose two evaluations">
          Select two completed jobs in{' '}
          <RouterLink href={buildAssessPaths.evaluations}>Evaluations</RouterLink> and choose
          Compare.
        </Alert>
      )}
    </ContentLayout>
  );
}
