import type { TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { formatValue } from '../../ec2/ec2-format';
import type { PrefixListEntry } from './prefix-lists-api';
import { usePrefixListEntries } from './prefix-lists-queries';

const COLUMNS: TableProps.ColumnDefinition<PrefixListEntry>[] = [
  {
    id: 'cidr',
    header: 'CIDR block',
    cell: (entry) => entry.cidr,
    sortingField: 'cidr',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (entry) => formatValue(entry.description),
    sortingField: 'description',
  },
];

interface PrefixListEntriesTableProps {
  prefixListId: string;
  /** The current version when left out. */
  version?: number;
  filters?: ReactNode;
  actions?: ReactNode;
}

/** The entries of one version of a prefix list. */
export function PrefixListEntriesTable({
  prefixListId,
  version,
  filters,
  actions,
}: PrefixListEntriesTableProps) {
  return (
    <ResourceTable
      title="Entries"
      variant="container"
      query={usePrefixListEntries(prefixListId, version)}
      columnDefinitions={COLUMNS}
      getKey={(entry) => entry.cidr}
      getName={(entry) => entry.cidr}
      getSearchTexts={(entry) => [entry.cidr, entry.description ?? '']}
      emptyTitle="No entries"
      emptyDescription="This version of the prefix list has no entries."
      filters={filters}
      renderActions={() => actions}
    />
  );
}
