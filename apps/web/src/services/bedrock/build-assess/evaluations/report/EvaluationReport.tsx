import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { isNotFound } from '../../../../../api/client';
import { EmptyState } from '../../../../../components/EmptyState';
import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useModelName } from '../../../components/use-model-name';
import { useEvaluationReport } from '../../build-assess-queries';
import type { EvaluationJob, EvaluationResult } from '../../build-assess-types';
import { formatDatasetName, formatTaskType } from '../evaluation-options';
import { MetricsTable } from './MetricsTable';
import { PromptsTable } from './PromptsTable';

const TITLE = 'Metrics summary';

function ResultContainer({ result }: { result: EvaluationResult }) {
  const modelName = useModelName();
  const { modelIdentifier, taskType, datasetName, unreadableCount } = result;
  return (
    <Container header={<Header variant="h2">{TITLE}</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Model', value: modelName(modelIdentifier) },
            { label: 'Task type', value: formatTaskType(taskType) },
            { label: 'Prompt dataset', value: formatDatasetName(datasetName) },
            { label: 'Number of prompts', value: result.recordCount },
            { label: 'Prompts with a response', value: result.responseCount },
          ]}
        />
        {unreadableCount > 0 && (
          <Alert type="warning">
            {unreadableCount === 1
              ? '1 line of the result file is not a result and is left out.'
              : `${unreadableCount} lines of the result file are not results and are left out.`}
          </Alert>
        )}
        <MetricsTable result={result} />
        <PromptsTable result={result} />
      </SpaceBetween>
    </Container>
  );
}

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

/** The scores of an ended job, read from its result files in S3. Built without a capture. */
export function EvaluationReport({ job }: { job: EvaluationJob }) {
  const { data: report, error, isPending, refetch } = useEvaluationReport(job.arn);

  if (report && report.results.length > 0) {
    return (
      <SpaceBetween size="l">
        {report.results.map((result) => (
          <ResultContainer
            key={`${result.modelIdentifier}/${result.taskType}/${result.datasetName}`}
            result={result}
          />
        ))}
      </SpaceBetween>
    );
  }

  function renderContent() {
    if (isPending) return <LoadingState text="Loading the results" />;
    if (isNotFound(error)) {
      return (
        <EmptyState
          title="No results"
          description="The S3 bucket of the results no longer exists."
        />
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
    return <EmptyState title="No results" description={missingResultsText(job)} />;
  }

  return <Container header={<Header variant="h2">{TITLE}</Header>}>{renderContent()}</Container>;
}
