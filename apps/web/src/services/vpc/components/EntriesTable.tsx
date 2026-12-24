import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useState } from 'react';

import { type ResourceQuery, ResourceTable } from '../../../components/ResourceTable';
import { type ResourceAction, ResourceActions } from './ResourceActions';

/** The button that adds an entry, in a dialog or on a page of its own. */
interface EntryCreation {
  label: string;
  /** Why no entry can be added now. */
  disabledReason?: string;
  onClick?: () => void;
  renderDialog?: (close: () => void) => ReactNode;
}

interface EntriesTableProps<Entry> {
  /** The plural name, for example "Associations". */
  title: string;
  query: ResourceQuery<Entry>;
  columns: TableProps.ColumnDefinition<Entry>[];
  getKey: (entry: Entry) => string;
  /** Names the row for screen readers when its key does not show in the table. */
  getName?: (entry: Entry) => string;
  getTexts: (entry: Entry) => ReadonlyArray<string | null | undefined>;
  emptyDescription: string;
  actions: ReadonlyArray<ResourceAction<Entry>>;
  creation: EntryCreation;
}

/** What belongs to one resource, on a tab of its details page, with an Actions menu. */
export function EntriesTable<Entry>({
  title,
  query,
  columns,
  getKey,
  getName = getKey,
  getTexts,
  emptyDescription,
  actions,
  creation,
}: EntriesTableProps<Entry>) {
  const [isCreating, setIsCreating] = useState(false);
  const { label, disabledReason, onClick, renderDialog } = creation;
  const createButton = (
    <Button
      disabled={disabledReason !== undefined}
      disabledReason={disabledReason}
      onClick={onClick ?? (() => setIsCreating(true))}
    >
      {label}
    </Button>
  );
  const lowerCaseTitle = title.toLowerCase();
  return (
    <div>
      <ResourceTable
        title={title}
        variant="container"
        query={query}
        columnDefinitions={columns}
        getKey={getKey}
        getName={getName}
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
      {isCreating && renderDialog?.(() => setIsCreating(false))}
    </div>
  );
}
