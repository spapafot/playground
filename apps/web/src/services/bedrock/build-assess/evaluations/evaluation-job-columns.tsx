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

type DescribeSource = (job: EvaluationJobSummary) => string;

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

/** Links to the model. An inference profile and responses of one's own have no page. */
function InferenceSource({ job, text }: { job: EvaluationJobSummary; text: string }) {
  const { data: modelOptions } = useModelOptions();
  const isCatalogModel = modelOptions?.models.some(({ modelId }) => modelId === text) ?? false;
  if (job.modelIdentifiers.length !== 1 || !isCatalogModel) return <>{text || EMPTY_VALUE}</>;
  return <RouterLink href={catalogPaths.modelDetails(text)}>{text}</RouterLink>;
}

function compareText(text: DescribeSource) {
  return (first: EvaluationJobSummary, second: EvaluationJobSummary) =>
    text(first).localeCompare(text(second));
}

/** The columns of the list, which the delete dialog repeats. */
export function jobColumns(
  describeSource: DescribeSource,
): (TableProps.ColumnDefinition<EvaluationJobSummary> & { id: string })[] {
  return [
    {
      id: 'name',
      header: 'Evaluation name',
      cell: (job) => (
        <RouterLink href={buildAssessPaths.evaluation(job.arn)}>{job.name}</RouterLink>
      ),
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
      cell: (job) => <InferenceSource job={job} text={describeSource(job)} />,
      sortingComparator: compareText(describeSource),
    },
    {
      id: 'evaluationType',
      header: 'Evaluation type',
      cell: (job) => formatEvaluationType(job),
      sortingComparator: compareText(formatEvaluationType),
    },
  ];
}
