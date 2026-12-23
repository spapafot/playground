import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { formatValue, MISSING_VALUE } from '../../ec2/ec2-format';
import { VpcResourceList } from '../components/VpcResourceList';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { prefixListPaths } from '../vpc-paths';
import { usePrefixListActions } from './prefix-list-actions';
import type { PrefixListSummary } from './prefix-lists-api';
import { usePrefixLists } from './prefix-lists-queries';

const COLUMNS: TableProps.ColumnDefinition<PrefixListSummary>[] = [
  {
    id: 'name',
    header: 'Prefix list name',
    cell: (list) => formatValue(list.name),
    sortingField: 'name',
    minWidth: 260,
  },
  {
    id: 'id',
    header: 'Prefix list ID',
    cell: ({ prefixListId }) => (
      <RouterLink href={prefixListPaths.details(prefixListId)}>{prefixListId}</RouterLink>
    ),
    sortingField: 'prefixListId',
    isRowHeader: true,
    minWidth: 220,
  },
  {
    id: 'maxEntries',
    header: 'Max entries',
    cell: (list) => list.maxEntries ?? MISSING_VALUE,
    sortingField: 'maxEntries',
  },
  {
    id: 'addressFamily',
    header: 'Address family',
    cell: (list) => formatValue(list.addressFamily),
    sortingField: 'addressFamily',
  },
  {
    id: 'state',
    header: 'State',
    cell: (list) => <VpcStateIndicator state={list.state} />,
    sortingField: 'state',
    minWidth: 170,
  },
  {
    id: 'version',
    header: 'Version',
    cell: (list) => list.version ?? MISSING_VALUE,
    sortingField: 'version',
  },
  {
    id: 'ownerId',
    header: 'Owner ID',
    cell: (list) => formatValue(list.ownerId),
    sortingField: 'ownerId',
  },
];

export function PrefixListListPage() {
  return (
    <VpcResourceList
      title="Managed prefix lists"
      resourceType="prefix list"
      paths={prefixListPaths}
      query={usePrefixLists()}
      columnDefinitions={COLUMNS}
      getId={(list) => list.prefixListId}
      getTexts={(list) => [list.name, list.addressFamily, list.state, list.ownerId]}
      actions={usePrefixListActions()}
    />
  );
}
