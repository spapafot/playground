import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import {
  evaluationStatus,
  formatDatasetName,
  formatEvaluationType,
  formatMetric,
  formatTaskType,
  isEvaluationJobDeletable,
  isEvaluationJobStoppable,
  toModelId,
} from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import { useEvaluationJob } from '../build-assess-queries';
import type { EvaluationDatasetMetrics, EvaluationJob } from '../build-assess-types';
import { StatusCell } from '../../components/StatusCell';
import { useModelName } from '../../components/use-model-name';
import { DeleteEvaluationJobsModal } from './DeleteEvaluationJobsModal';
import { StopEvaluationJobsModal } from './StopEvaluationJobsModal';
import { isMissingResource } from '../../bedrock-errors';

function DatasetValue({ config }: { config: EvaluationDatasetMetrics }) {
  if (!config.datasetS3Uri) return <>{formatDatasetName(config.datasetName)}</>;
  return (
    <SpaceBetween size="xxs">
      <Box>{config.datasetName}</Box>
      <CopyableValue label="Prompt dataset S3 URI" value={config.datasetS3Uri} />
    </SpaceBetween>
  );
}

function JobContent({ job }: { job: EvaluationJob }) {
  const modelName = useModelName();
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Evaluation details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Evaluation name', value: job.name },
            { label: 'Job ARN', value: <CopyableValue label="Job ARN" value={job.arn} /> },
            { label: 'Status', value: <StatusCell status={evaluationStatus(job.status)} /> },
            { label: 'Evaluation type', value: formatEvaluationType(job) },
            { label: 'Description', value: job.description ?? EMPTY_VALUE },
            { label: 'Service role', value: job.roleArn ?? EMPTY_VALUE },
            { label: 'Creation time', value: formatDateTime(job.createdAt) },
            { label: 'Last modified time', value: formatDateTime(job.lastModifiedAt) },
            ...(job.failureMessages.length > 0
              ? [
                  {
                    label: 'Failure messages',
                    value: (
                      <SpaceBetween size="xxs">
                        {job.failureMessages.map((message) => (
                          <Box key={message} color="text-status-error">
                            {message}
                          </Box>
                        ))}
                      </SpaceBetween>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Models</Header>}>
        <KeyValuePairs
          columns={2}
          items={
            job.models.length > 0
              ? job.models.map((model) => ({
                  label: 'Model',
                  value: `${modelName(model.modelIdentifier)} (${toModelId(model.modelIdentifier)})`,
                }))
              : [{ label: 'Model', value: EMPTY_VALUE }]
          }
        />
      </Container>
      <Container header={<Header variant="h2">Task type and metrics</Header>}>
        <SpaceBetween size="l">
          {job.datasetMetricConfigs.map((config) => (
            <KeyValuePairs
              key={`${config.taskType ?? ''}-${config.datasetName}`}
              columns={3}
              items={[
                { label: 'Task type', value: formatTaskType(config.taskType) },
                { label: 'Prompt dataset', value: <DatasetValue config={config} /> },
                {
                  label: 'Metrics',
                  value: config.metricNames.map(formatMetric).join(', ') || EMPTY_VALUE,
                },
              ]}
            />
          ))}
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Evaluation results</Header>}>
        <KeyValuePairs
          items={[
            {
              label: 'S3 URI',
              value: job.outputS3Uri ? (
                <CopyableValue label="Evaluation results S3 URI" value={job.outputS3Uri} />
              ) : (
                EMPTY_VALUE
              ),
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. The page refreshes by itself while the job runs. */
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
    return <JobContent job={job} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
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
          jobs={[job]}
          onDismiss={() => setModal(null)}
          onDeleted={() => navigate(buildAssessPaths.evaluations)}
        />
      )}
    </ContentLayout>
  );
}
