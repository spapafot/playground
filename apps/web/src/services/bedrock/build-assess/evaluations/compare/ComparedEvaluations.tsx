import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';

import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { useModelName } from '../../../components/use-model-name';
import { formatEvaluationType } from '../../build-assess-format';
import { buildAssessPaths } from '../../build-assess-paths';
import type { EvaluationJob } from '../../build-assess-types';
import { formatDatasetName } from '../evaluation-options';

/** Own datasets with their location: two jobs can use the same name for different files. */
function describeDatasets(job: EvaluationJob): string {
  return job.datasetMetricConfigs
    .map(({ datasetName, datasetS3Uri }) =>
      datasetS3Uri ? `${datasetName} (${datasetS3Uri})` : formatDatasetName(datasetName),
    )
    .join(', ');
}

export function ComparedEvaluations({ jobs }: { jobs: readonly EvaluationJob[] }) {
  const modelName = useModelName();
  return (
    <Table
      variant="container"
      items={jobs}
      trackBy="arn"
      wrapLines
      ariaLabels={{ tableLabel: 'Evaluations' }}
      header={<Header variant="h2">Evaluations</Header>}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Evaluation name',
          cell: ({ arn, name }) => (
            <RouterLink href={buildAssessPaths.evaluation(arn)}>{name}</RouterLink>
          ),
          isRowHeader: true,
        },
        {
          id: 'source',
          header: 'Inference source',
          cell: ({ models, ownResponsesName }) =>
            models.map(({ modelIdentifier }) => modelName(modelIdentifier)).join(', ') ||
            (ownResponsesName ?? EMPTY_VALUE),
        },
        { id: 'type', header: 'Evaluation type', cell: (job) => formatEvaluationType(job) },
        {
          id: 'datasets',
          header: 'Prompt datasets',
          cell: (job) => describeDatasets(job) || EMPTY_VALUE,
        },
        {
          id: 'createdAt',
          header: 'Creation time',
          cell: ({ createdAt }) => formatDateTime(createdAt),
        },
      ]}
    />
  );
}
