import type { TableProps } from '@cloudscape-design/components/table';

import { InfoLink } from '../../../components/InfoLink';
import { cloudFrontApi } from '../cloudfront-api';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail, ErrorResponse } from '../cloudfront-types';
import { PartsTable } from '../distribution/PartsTable';

const COLUMNS: TableProps.ColumnDefinition<ErrorResponse>[] = [
  {
    id: 'errorCode',
    header: 'HTTP error code',
    cell: ({ errorCode }) => errorCode,
    sortingField: 'errorCode',
    isRowHeader: true,
  },
  {
    id: 'minTtl',
    header: 'Minimum TTL (seconds)',
    cell: ({ minTtl }) => minTtl,
    sortingField: 'minTtl',
  },
  {
    id: 'pagePath',
    header: 'Response page path',
    cell: ({ pagePath }) => orEmpty(pagePath),
    sortingField: 'pagePath',
  },
  {
    id: 'responseCode',
    header: 'HTTP response code',
    cell: ({ responseCode }) => orEmpty(responseCode),
    sortingField: 'responseCode',
  },
];

export function ErrorPagesTab({ distribution: { id } }: { distribution: DistributionDetail }) {
  return (
    <PartsTable
      distributionId={id}
      title="Error pages"
      info={<InfoLink topic="Error pages" />}
      partLabel="custom error response"
      getParts={(distribution) => distribution.errorResponses}
      getName={({ errorCode }) => String(errorCode)}
      getSearchTexts={({ errorCode, pagePath, responseCode }) => [
        String(errorCode),
        pagePath ?? '',
        responseCode ?? '',
      ]}
      columnDefinitions={COLUMNS}
      createPath={cloudFrontPaths.createErrorResponse(id)}
      createText="Create custom error response"
      editPath={({ errorCode }) => cloudFrontPaths.editErrorResponse(id, errorCode)}
      onDelete={({ errorCode }) => cloudFrontApi.deleteErrorResponse(id, errorCode)}
      emptyTitle="No error pages"
      emptyDescription="You don't have any custom error responses."
    />
  );
}
