import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../config';
import { fromTagMap } from '../utils/tags';
import { EmptyState } from './EmptyState';

interface TagsTableProps {
  tags: Readonly<Record<string, string>>;
  /** Shown under "No tags", for example "This queue does not have any tags." */
  emptyDescription?: string;
  title?: string;
  /** Header actions, for example a "Manage tags" button. */
  actions?: ReactNode;
}

/** Read-only Key / Value table, as on the console's Tags tabs. */
export function TagsTable({
  tags,
  emptyDescription = 'There are no tags associated with this resource.',
  title = 'Tags',
  actions,
}: TagsTableProps) {
  const rows = fromTagMap(tags);

  return (
    <Table
      items={rows}
      trackBy="key"
      header={
        <Header counter={`(${rows.length})`} actions={actions}>
          {title}
        </Header>
      }
      columnDefinitions={[
        { id: 'key', header: 'Key', cell: (tag) => tag.key, isRowHeader: true },
        { id: 'value', header: 'Value', cell: (tag) => tag.value || EMPTY_VALUE },
      ]}
      empty={<EmptyState title="No tags" description={emptyDescription} />}
    />
  );
}
