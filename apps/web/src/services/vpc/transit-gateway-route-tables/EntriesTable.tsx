import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useState } from 'react';

import { type ResourceQuery, ResourceTable } from '../../../components/ResourceTable';
import { type ResourceAction, ResourceActions } from '../components/ResourceActions';

interface EntriesTableProps<Entry> {
  /** The plural name, for example "Associations". */
  title: string;
  query: ResourceQuery<Entry>;
  columns: TableProps.ColumnDefinition<Entry>[];
  getKey: (entry: Entry) => string;
  getTexts: (entry: Entry) => ReadonlyArray<string | null | undefined>;
  emptyDescription: string;
  actions: ReadonlyArray<ResourceAction<Entry>>;
  createLabel: string;
  renderCreateDialog: (close: () => void) => ReactNode;
}

/** The entries of one tab of a transit gateway route table, created and changed in dialogs. */
export function EntriesTable<Entry>({
  title,
  query,
  columns,
  getKey,
  getTexts,
  emptyDescription,
  actions,
  createLabel,
  renderCreateDialog,
}: EntriesTableProps<Entry>) {
  const [isCreating, setIsCreating] = useState(false);
  const createButton = <Button onClick={() => setIsCreating(true)}>{createLabel}</Button>;
  const lowerCaseTitle = title.toLowerCase();
  return (
    <div>
      <ResourceTable
        title={title}
        variant="container"
        query={query}
        columnDefinitions={columns}
        getKey={getKey}
        getName={getKey}
        getSearchTexts={(entry) =>
          getTexts(entry).filter((text) => text !== null && text !== undefined)
        }
        emptyTitle={`No ${lowerCaseTitle}`}
        emptyDescription={emptyDescription}
        emptyAction={createButton}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <ResourceActions
              resource={selected}
              actions={actions}
              ariaLabel={`Actions for ${lowerCaseTitle}`}
            />
            {createButton}
          </SpaceBetween>
        )}
      />
      {isCreating && renderCreateDialog(() => setIsCreating(false))}
    </div>
  );
}
