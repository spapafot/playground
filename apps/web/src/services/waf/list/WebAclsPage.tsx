import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable } from '../../../components/ResourceTable';
import { useWebAcls } from '../waf-queries';
import type { WebAcl } from '../waf-types';

const COLUMNS: TableProps.ColumnDefinition<WebAcl>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (webAcl) => webAcl.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'scope',
    header: 'Scope',
    cell: (webAcl) => (webAcl.scope === 'CLOUDFRONT' ? 'CloudFront (Global)' : 'Regional'),
    sortingField: 'scope',
  },
  { id: 'arn', header: 'ARN', cell: (webAcl) => webAcl.arn, sortingField: 'arn' },
  { id: 'id', header: 'ID', cell: (webAcl) => webAcl.id, sortingField: 'id' },
];

export function WebAclsPage() {
  const query = useWebAcls();
  return (
    <ResourceTable
      title="Protection packs (web ACLs)"
      resourceLabel="protection packs (web ACLs)"
      query={query}
      columnDefinitions={COLUMNS}
      getKey={(webAcl) => webAcl.arn}
      getName={(webAcl) => webAcl.name}
      getSearchTexts={(webAcl) => [webAcl.name, webAcl.id, webAcl.arn]}
      emptyTitle="No protection packs (web ACLs)"
      emptyDescription="There are no protection packs (web ACLs) to display."
    />
  );
}
