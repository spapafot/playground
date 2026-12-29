import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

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
} from '../build-assess-format';
import { useEvaluationJobTags, useSetEvaluationJobTags } from '../build-assess-queries';
import type { CustomMetric, EvaluatedKnowledgeBase, EvaluationJob } from '../build-assess-types';
import { InferenceConfigurationModal } from './InferenceConfigurationModal';
import { EvaluationPrompts } from './report/EvaluationPrompts';
import { EvaluationReport } from './report/EvaluationReport';
import { S3UriLink } from './S3UriLink';

type Item = KeyValuePairsProps.Item;

const SEARCH_TYPE_LABELS: Record<string, string> = {
  HYBRID: 'Hybrid search (semantic & text)',
  SEMANTIC: 'Semantic search only',
};

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function taskTypesOf(job: EvaluationJob): string[] {
  return unique(job.datasetMetricConfigs.flatMap(({ taskType }) => taskType ?? []));
}

/** The folder of the result files of a completed job, otherwise the location the job was given. */
function resultsLocation(job: EvaluationJob): string | null {
  const model = job.models[0];
  const [taskType, ...otherTaskTypes] = taskTypesOf(job);
  const isOneFolder = taskType !== undefined && otherTaskTypes.length === 0;
  if (!job.outputS3Uri || job.status !== 'Completed' || !model || !isOneFolder) {
    return job.outputS3Uri;
  }
  const jobFolder = `${job.outputS3Uri.replace(/\/+$/, '')}/${job.name}/${job.id}`;
  return `${jobFolder}/models/${model.modelIdentifier}/taskTypes/${taskType}/datasets/`;
}

/** The values as Bedrock names them, as in the console: "QuestionAndAnswer", "Builtin.Accuracy". */
function SummaryContainer({ job }: { job: EvaluationJob }) {
  const metricNames = unique(job.datasetMetricConfigs.flatMap((config) => config.metricNames));
  return (
    <Container header={<Header variant="h2">Evaluation summary</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'inference task types', value: taskTypesOf(job).join(', ') || EMPTY_VALUE },
          {
            label: `Inference task metrics (${metricNames.length})`,
            value: metricNames.join(', ') || EMPTY_VALUE,
          },
          { label: 'Status', value: <StatusCell status={evaluationStatus(job.status)} /> },
        ]}
      />
    </Container>
  );
}

function knowledgeBaseItems(
  knowledgeBase: EvaluatedKnowledgeBase,
  modelName: (modelIdentifier: string) => string,
): Item[] {
  const { knowledgeBaseId, responseModelIdentifier, searchType, numberOfResults } = knowledgeBase;
  return [
    {
      label: 'Knowledge Base',
      value: (
        <RouterLink href={knowledgeBasesPaths.knowledgeBase(knowledgeBaseId)}>
          {knowledgeBaseId}
        </RouterLink>
      ),
    },
    {
      label: 'Response generator model',
      value: responseModelIdentifier ? modelName(responseModelIdentifier) : 'None: retrieval only',
    },
    {
      label: 'Search type',
      value: searchType ? (SEARCH_TYPE_LABELS[searchType] ?? searchType) : 'Default',
    },
    { label: 'Maximum number of source chunks', value: numberOfResults ?? 'Default' },
  ];
}

function ConfigurationContainer({ job }: { job: EvaluationJob }) {
  const modelName = useModelName();
  const [isInferenceConfigurationOpen, setIsInferenceConfigurationOpen] = useState(false);
  const { knowledgeBase, ownResponsesName, customMetricsEvaluatorModelIdentifier } = job;
  // An automatic evaluation has one model
  const model = job.models[0];
  const location = resultsLocation(job);
  const items: Item[] = [
    ...(model ? [{ label: 'Model', value: modelName(model.modelIdentifier) }] : []),
    ...(ownResponsesName
      ? [{ label: 'Your own inference responses', value: ownResponsesName }]
      : []),
    ...(knowledgeBase ? knowledgeBaseItems(knowledgeBase, modelName) : []),
    {
      label: 'Evaluation results location',
      value: location ? (
        <CopyableValue label="Evaluation results location" value={location}>
          <S3UriLink uri={location} />
        </CopyableValue>
      ) : (
        EMPTY_VALUE
      ),
    },
    { label: 'Task type', value: taskTypesOf(job).join(', ') || EMPTY_VALUE },
    ...(model
      ? [
          {
            label: 'Inference configuration',
            value: model.inferenceParams ? (
              <Button variant="inline-link" onClick={() => setIsInferenceConfigurationOpen(true)}>
                See inference configuration
              </Button>
            ) : (
              'Default'
            ),
          },
        ]
      : []),
    ...job.evaluatorModelIdentifiers.map((evaluator) => ({
      label: 'Evaluator model',
      value: modelName(evaluator),
    })),
    ...(customMetricsEvaluatorModelIdentifier
      ? [
          {
            label: 'Evaluator model for custom metrics',
            value: modelName(customMetricsEvaluatorModelIdentifier),
          },
        ]
      : []),
  ];
  return (
    <Container header={<Header variant="h2">Job configuration summary</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs columns={3} items={items} />
        {knowledgeBase?.filter && (
          <div>
            <Box variant="awsui-key-label">Filters</Box>
            <JsonBlock text={JSON.stringify(knowledgeBase.filter, null, 2)} label="Filters" />
          </div>
        )}
      </SpaceBetween>
      {isInferenceConfigurationOpen && model?.inferenceParams && (
        <InferenceConfigurationModal
          modelName={modelName(model.modelIdentifier)}
          inferenceParams={model.inferenceParams}
          onDismiss={() => setIsInferenceConfigurationOpen(false)}
        />
      )}
    </Container>
  );
}

function DetailsContainer({ job }: { job: EvaluationJob }) {
  return (
    <Container header={<Header variant="h2">Evaluation details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Job ARN', value: <CopyableValue label="Job ARN" value={job.arn} /> },
          { label: 'Evaluation type', value: formatEvaluationType(job) },
          { label: 'Description', value: job.description ?? EMPTY_VALUE },
          { label: 'Service role', value: job.roleArn ?? EMPTY_VALUE },
          { label: 'KMS key', value: job.kmsKeyArn ?? 'AWS owned key' },
          { label: 'Creation time', value: formatDateTime(job.createdAt) },
          { label: 'Last modified time', value: formatDateTime(job.lastModifiedAt) },
        ]}
      />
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

/**
 * The console's report, then what only Playground shows: the prompts, the custom metrics, the
 * details and the tags. The console opens the page of an ended job only, Playground also that of a
 * running one.
 */
export function EvaluationJobContent({ job }: { job: EvaluationJob }) {
  const tags = useEvaluationJobTags(job.arn);
  const setTags = useSetEvaluationJobTags(job.arn);
  return (
    <SpaceBetween size="l">
      {job.failureMessages.length > 0 && (
        <Alert type="error" header="The evaluation job failed">
          {job.failureMessages.map((message) => (
            <div key={message}>{message}</div>
          ))}
        </Alert>
      )}
      <SummaryContainer job={job} />
      <EvaluationReport job={job} />
      <ConfigurationContainer job={job} />
      {!isEvaluationJobRunning(job.status) && <EvaluationPrompts jobArn={job.arn} />}
      {job.customMetrics.length > 0 && <CustomMetricsTable metrics={job.customMetrics} />}
      <DetailsContainer job={job} />
      <ResourceTags query={tags} mutation={setTags} resourceLabel="evaluation job" />
    </SpaceBetween>
  );
}
