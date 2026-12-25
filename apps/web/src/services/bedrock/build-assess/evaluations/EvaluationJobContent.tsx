import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../../components/CopyableValue';
import { JsonBlock } from '../../../../components/JsonBlock';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { ResourceTags } from '../../components/ResourceTags';
import { StatusCell } from '../../components/StatusCell';
import { useModelName } from '../../components/use-model-name';
import { knowledgeBasesPaths } from '../../knowledge-bases/knowledge-bases-paths';
import {
  evaluationStatus,
  formatEvaluationType,
  isEvaluationJobRunning,
  toModelId,
} from '../build-assess-format';
import { useEvaluationJobTags, useSetEvaluationJobTags } from '../build-assess-queries';
import type { CustomMetric, EvaluationDatasetMetrics, EvaluationJob } from '../build-assess-types';
import { formatDatasetName, formatMetric, formatTaskType } from './evaluation-options';
import { EvaluationReport } from './report/EvaluationReport';

type Items = KeyValuePairsProps['items'];

const SEARCH_TYPE_LABELS: Record<string, string> = {
  HYBRID: 'Hybrid search (semantic & text)',
  SEMANTIC: 'Semantic search only',
};

function DatasetValue({ config }: { config: EvaluationDatasetMetrics }) {
  if (!config.datasetS3Uri) return <>{formatDatasetName(config.datasetName)}</>;
  return (
    <SpaceBetween size="xxs">
      <Box>{config.datasetName}</Box>
      <CopyableValue label="Prompt dataset S3 URI" value={config.datasetS3Uri} />
    </SpaceBetween>
  );
}

function DetailsContainer({ job }: { job: EvaluationJob }) {
  const failure: Items =
    job.failureMessages.length === 0
      ? []
      : [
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
        ];
  return (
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
          { label: 'KMS key', value: job.kmsKeyArn ?? 'AWS owned key' },
          { label: 'Creation time', value: formatDateTime(job.createdAt) },
          { label: 'Last modified time', value: formatDateTime(job.lastModifiedAt) },
          ...failure,
        ]}
      />
    </Container>
  );
}

function InferenceSourceContainer({ job }: { job: EvaluationJob }) {
  const modelName = useModelName();
  const { knowledgeBase, ownResponsesName, models } = job;
  const nameWithId = (model: string) => `${modelName(model)} (${toModelId(model)})`;
  const items: Items = [
    ...models.map((model) => ({ label: 'Model', value: nameWithId(model.modelIdentifier) })),
    ...(ownResponsesName
      ? [{ label: 'Your own inference responses', value: ownResponsesName }]
      : []),
    ...(knowledgeBase
      ? [
          {
            label: 'Knowledge Base',
            value: (
              <RouterLink href={knowledgeBasesPaths.knowledgeBase(knowledgeBase.knowledgeBaseId)}>
                {knowledgeBase.knowledgeBaseId}
              </RouterLink>
            ),
          },
          {
            label: 'Response generator model',
            value: knowledgeBase.responseModelIdentifier
              ? nameWithId(knowledgeBase.responseModelIdentifier)
              : 'None: retrieval only',
          },
          {
            label: 'Search type',
            value: knowledgeBase.searchType
              ? (SEARCH_TYPE_LABELS[knowledgeBase.searchType] ?? knowledgeBase.searchType)
              : 'Default',
          },
          {
            label: 'Maximum number of source chunks',
            value: knowledgeBase.numberOfResults ?? 'Default',
          },
        ]
      : []),
    ...job.evaluatorModelIdentifiers.map((model) => ({
      label: 'Evaluator model',
      value: nameWithId(model),
    })),
    ...(job.customMetricsEvaluatorModelIdentifier
      ? [
          {
            label: 'Evaluator model for custom metrics',
            value: nameWithId(job.customMetricsEvaluatorModelIdentifier),
          },
        ]
      : []),
  ];
  return (
    <Container header={<Header variant="h2">Inference source</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={3}
          items={items.length > 0 ? items : [{ label: 'Model', value: EMPTY_VALUE }]}
        />
        {knowledgeBase?.filter && (
          <div>
            <Box variant="awsui-key-label">Filters</Box>
            <JsonBlock text={JSON.stringify(knowledgeBase.filter, null, 2)} label="Filters" />
          </div>
        )}
      </SpaceBetween>
    </Container>
  );
}

function CustomMetricsTable({ metrics }: { metrics: CustomMetric[] }) {
  return (
    <Table
      variant="container"
      items={metrics}
      trackBy="name"
      wrapLines
      ariaLabels={{ tableLabel: 'Custom metrics' }}
      header={
        <Header variant="h2" counter={`(${metrics.length})`}>
          Custom metrics
        </Header>
      }
      columnDefinitions={[
        { id: 'name', header: 'Metric name', cell: ({ name }) => name, isRowHeader: true },
        {
          id: 'instructions',
          header: 'Instructions',
          cell: ({ instructions }) => instructions,
        },
        {
          id: 'ratingScale',
          header: 'Rating scale',
          cell: ({ ratingScale }) =>
            ratingScale.map(({ value, definition }) => `${value}: ${definition}`).join(', ') ||
            EMPTY_VALUE,
        },
      ]}
    />
  );
}

/** Everything a job was created with, built without a capture. */
export function EvaluationJobContent({ job }: { job: EvaluationJob }) {
  const tags = useEvaluationJobTags(job.arn);
  const setTags = useSetEvaluationJobTags(job.arn);
  return (
    <SpaceBetween size="l">
      <DetailsContainer job={job} />
      {!isEvaluationJobRunning(job.status) && <EvaluationReport jobArn={job.arn} />}
      <InferenceSourceContainer job={job} />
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
      {job.customMetrics.length > 0 && <CustomMetricsTable metrics={job.customMetrics} />}
      <Container header={<Header variant="h2">Evaluation results S3 location</Header>}>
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
      <ResourceTags query={tags} mutation={setTags} resourceLabel="evaluation job" />
    </SpaceBetween>
  );
}
