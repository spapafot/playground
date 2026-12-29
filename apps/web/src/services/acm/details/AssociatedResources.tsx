import { useCollection } from '@cloudscape-design/collection-hooks';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { AssociatedResource } from '../AssociatedResource';
import { PAGINATION_LABELS } from '../pagination-labels';

const TITLE = 'Associated resources';

export function AssociatedResources({ arns }: { arns: readonly string[] }) {
  const { items, collectionProps, paginationProps } = useCollection(arns, {
    pagination: { pageSize: DEFAULT_PAGE_SIZE },
  });
  return (
    <Table
      {...collectionProps}
      items={items}
      trackBy={(arn) => arn}
      wrapLines
      ariaLabels={{ tableLabel: TITLE }}
      empty={
        <EmptyState
          title="No associated resources"
          description="No resource uses this certificate."
        />
      }
      columnDefinitions={[
        {
          id: 'resources',
          header: 'Resources',
          cell: (arn) => <AssociatedResource arn={arn} />,
          isRowHeader: true,
        },
      ]}
      header={<Header counter={`(${arns.length})`}>{TITLE}</Header>}
      pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
    />
  );
}
