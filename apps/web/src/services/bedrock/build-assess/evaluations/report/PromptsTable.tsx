import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Table from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../../../config';
import type { EvaluationRecord, EvaluationResult } from '../../build-assess-types';
import { formatMetric } from '../evaluation-options';
import { formatScore } from './format-score';

const PAGE_SIZE = 10;

function ResponseCell({ record }: { record: EvaluationRecord }) {
  if (record.error) return <Box color="text-status-error">{record.error}</Box>;
  return <>{record.response ?? EMPTY_VALUE}</>;
}

/** What the model answered to each prompt of the dataset. */
export function PromptsTable({ result }: { result: EvaluationResult }) {
  const { recordCount, records, datasetName } = result;
  const { items, collectionProps, paginationProps } = useCollection(records, {
    pagination: { pageSize: PAGE_SIZE },
  });
  return (
    <Table
      {...collectionProps}
      variant="embedded"
      items={items}
      wrapLines
      ariaLabels={{ tableLabel: `Prompts of ${datasetName}` }}
      header={
        <Header
          variant="h3"
          counter={`(${recordCount})`}
          description={
            records.length < recordCount
              ? `The first ${records.length} prompts. The scores above cover all of them.`
              : undefined
          }
        >
          Prompts
        </Header>
      }
      empty="No prompts"
      pagination={
        <Pagination
          {...paginationProps}
          ariaLabels={{
            nextPageLabel: 'Next page',
            previousPageLabel: 'Previous page',
            pageLabel: (pageNumber) => `Page ${pageNumber}`,
          }}
        />
      }
      columnDefinitions={[
        { id: 'prompt', header: 'Prompt', cell: ({ prompt }) => prompt, isRowHeader: true },
        { id: 'response', header: 'Response', cell: (record) => <ResponseCell record={record} /> },
        {
          id: 'groundTruth',
          header: 'Ground truth',
          cell: ({ referenceResponse }) => referenceResponse ?? EMPTY_VALUE,
        },
        { id: 'category', header: 'Category', cell: ({ category }) => category ?? EMPTY_VALUE },
        {
          id: 'scores',
          header: 'Scores',
          cell: ({ scores }) =>
            scores
              .filter(({ score }) => score !== null)
              .map(({ metricName, score }) => `${formatMetric(metricName)}: ${formatScore(score)}`)
              .join(', ') || EMPTY_VALUE,
        },
      ]}
    />
  );
}
