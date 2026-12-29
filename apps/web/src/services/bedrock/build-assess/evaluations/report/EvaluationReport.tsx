import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { isNotFound } from '../../../../../api/client';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { isEvaluationJobRunning } from '../../build-assess-format';
import { useEvaluationReport } from '../../build-assess-queries';
import type { EvaluationJob, EvaluationResult } from '../../build-assess-types';
import { MetricContainer } from './MetricContainer';

/** Why an ended job has no result file. Its failure messages are on the page already. */
function missingResultsText(job: EvaluationJob): string {
  if (job.status === 'Failed') return 'The job failed and wrote no results to its S3 location.';
  const text = 'The job wrote no results to its S3 location.';
  if (job.status === 'Stopped') return `${text} It was stopped.`;
  if (job.applicationType === 'RagEvaluation') {
    return `${text} The emulator writes none for RAG evaluations.`;
  }
  return job.ownResponsesName
    ? `${text} The emulator writes none for responses of your own.`
    : text;
}

interface MetricContainersProps {
  job: EvaluationJob;
  results: readonly EvaluationResult[];
  isLoading?: boolean;
}

function MetricContainers({ job, results, isLoading = false }: MetricContainersProps) {
  const metricNames = new Set(job.datasetMetricConfigs.flatMap(({ metricNames }) => metricNames));
  return (
    <SpaceBetween size="l">
      {[...metricNames].map((metricName) => (
        <MetricContainer
          key={metricName}
          metricName={metricName}
          datasets={job.datasetMetricConfigs.filter((config) =>
            config.metricNames.includes(metricName),
          )}
          results={results}
          isLoading={isLoading}
        />
      ))}
    </SpaceBetween>
  );
}

function EndedJobReport({ job }: { job: EvaluationJob }) {
  const { data: report, error, isPending, refetch } = useEvaluationReport(job.arn);
  const results = report?.results ?? [];

  function renderProblem() {
    if (isNotFound(error)) {
      return (
        <Alert type="info" header="No results">
          The S3 bucket of the results no longer exists.
        </Alert>
      );
    }
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="evaluation results"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || results.length > 0) return null;
    return (
      <Alert type="info" header="No results">
        {missingResultsText(job)}
      </Alert>
    );
  }

  return (
    <SpaceBetween size="l">
      {renderProblem()}
      <MetricContainers job={job} results={results} isLoading={isPending} />
    </SpaceBetween>
  );
}

/** The metrics of a job. The scores come from its result files in S3, once it has ended. */
export function EvaluationReport({ job }: { job: EvaluationJob }) {
  return isEvaluationJobRunning(job.status) ? (
    <MetricContainers job={job} results={[]} />
  ) : (
    <EndedJobReport job={job} />
  );
}
