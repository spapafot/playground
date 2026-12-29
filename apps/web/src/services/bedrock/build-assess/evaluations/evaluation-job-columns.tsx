import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useModelOptions } from '../../bedrock-queries';
import { catalogPaths } from '../../catalog/catalog-paths';
import { StatusCell } from '../../components/StatusCell';
import {
  evaluationStatus,
  formatEvaluationType,
  formatGmtDateTime,
  toModelId,
} from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import type { EvaluationJob, EvaluationJobSummary } from '../build-assess-types';

/** A job with the texts of its columns, so that the table can sort by them. */
export interface EvaluationJobRow extends EvaluationJobSummary {
  inferenceSource: string;
  evaluationType: string;
}

/** The row of a job in the list, for a job that was read on its own. */
export function toJobSummary(job: EvaluationJob): EvaluationJobSummary {
  return {
    arn: job.arn,
    id: job.id,
    name: job.name,
    status: job.status,
    jobType: job.jobType,
    applicationType: job.applicationType,
    taskTypes: job.datasetMetricConfigs.flatMap(({ taskType }) => taskType ?? []),
    modelIdentifiers: job.models.map(({ modelIdentifier }) => modelIdentifier),
    knowledgeBaseIds: job.knowledgeBase ? [job.knowledgeBase.knowledgeBaseId] : [],
    ownResponsesNames: job.ownResponsesName ? [job.ownResponsesName] : [],
    evaluatorModelIdentifiers: job.evaluatorModelIdentifiers,
    createdAt: job.createdAt,
  };
}

/** What a job evaluates, by id: "amazon.nova-pro-v1:0". Empty when nothing is known. */
export function describeInferenceSource(job: EvaluationJobSummary): string {
  return [
    ...job.modelIdentifiers.map(toModelId),
    ...job.knowledgeBaseIds,
    ...job.ownResponsesNames,
  ].join(', ');
}

/** `inferenceSource` replaces the ids, for a list that knows the names. */
export function toJobRow(
  job: EvaluationJobSummary,
  inferenceSource = describeInferenceSource(job),
): EvaluationJobRow {
  return { ...job, inferenceSource, evaluationType: formatEvaluationType(job) };
}

/** Links to the model. An inference profile and responses of one's own have no page. */
function InferenceSource({ job }: { job: EvaluationJobRow }) {
  const { data: modelOptions } = useModelOptions();
  const { inferenceSource, modelIdentifiers } = job;
  const isCatalogModel =
    modelIdentifiers.length === 1 &&
    modelOptions?.models.some(({ modelId }) => modelId === inferenceSource);
  if (!isCatalogModel) return <>{inferenceSource || EMPTY_VALUE}</>;
  return (
    <RouterLink href={catalogPaths.modelDetails(inferenceSource)}>{inferenceSource}</RouterLink>
  );
}

/** The columns of the list, which the delete dialog repeats. */
export const JOB_COLUMNS: (TableProps.ColumnDefinition<EvaluationJobRow> & { id: string })[] = [
  {
    id: 'name',
    header: 'Evaluation name',
    cell: (job) => <RouterLink href={buildAssessPaths.evaluation(job.arn)}>{job.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'createdAt',
    header: 'Creation time (GMT)',
    cell: (job) => formatGmtDateTime(job.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'status',
    header: 'Status',
    minWidth: 130,
    cell: (job) => <StatusCell status={evaluationStatus(job.status)} />,
    sortingField: 'status',
  },
  {
    id: 'inferenceSource',
    header: 'Inference source',
    cell: (job) => <InferenceSource job={job} />,
    sortingField: 'inferenceSource',
  },
  {
    id: 'evaluationType',
    header: 'Evaluation type',
    cell: ({ evaluationType }) => evaluationType,
    sortingField: 'evaluationType',
  },
];
