import Table from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../config';
import type { ValidationFailure } from '../cloudformation-types';

/** What CloudFormation found when it checked the template before the first resource. */
export function ValidationFailuresTable({ failures }: { failures: readonly ValidationFailure[] }) {
  return (
    <Table
      variant="embedded"
      items={failures}
      wrapLines
      resizableColumns
      ariaLabels={{ tableLabel: 'Validation results' }}
      columnDefinitions={[
        {
          id: 'logicalId',
          header: 'Logical ID',
          cell: ({ logicalId }) => logicalId ?? EMPTY_VALUE,
          isRowHeader: true,
          width: 160,
        },
        {
          id: 'type',
          header: 'Resource type',
          cell: ({ resourceType }) => resourceType ?? EMPTY_VALUE,
          width: 200,
        },
        { id: 'path', header: 'Path', cell: ({ path }) => path ?? EMPTY_VALUE, width: 240 },
        { id: 'reason', header: 'Reason', cell: ({ reason }) => reason ?? EMPTY_VALUE, width: 380 },
      ]}
    />
  );
}
