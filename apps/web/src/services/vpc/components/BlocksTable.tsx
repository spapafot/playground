import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { FormEvent, ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';

interface BlockRemoval<Block> {
  /** Names the button for screen readers, for example "Remove 10.1.0.0/16". */
  getLabel: (block: Block) => string;
  /** Why the block cannot be removed, or undefined when it can. */
  getDisabledReason?: (block: Block) => string | undefined;
  onRemove: (block: Block) => void;
  /** The key of the block that is being removed. */
  removingKey?: string;
}

interface BlocksTableProps<Block> {
  title: string;
  description?: string;
  blocks: readonly Block[];
  columns: TableProps.ColumnDefinition<Block>[];
  getKey: (block: Block) => string;
  emptyTitle: string;
  emptyDescription: string;
  loading?: boolean;
  actions?: ReactNode;
  /** Adds a "Remove" button to every row; each one takes effect at once. */
  removal?: BlockRemoval<Block>;
  /** The form that adds a block, under the rows. */
  children?: ReactNode;
}

/** The few CIDR blocks or reservations of one resource, on a tab or on the page that edits them. */
export function BlocksTable<Block>({
  title,
  description,
  blocks,
  columns,
  getKey,
  emptyTitle,
  emptyDescription,
  loading = false,
  actions,
  removal,
  children,
}: BlocksTableProps<Block>) {
  const removeColumn: TableProps.ColumnDefinition<Block>[] = removal
    ? [
        {
          id: 'remove',
          header: 'Actions',
          cell: (block) => {
            const disabledReason = removal.getDisabledReason?.(block);
            return (
              <Button
                variant="inline-link"
                ariaLabel={removal.getLabel(block)}
                disabled={disabledReason !== undefined}
                disabledReason={disabledReason}
                loading={removal.removingKey === getKey(block)}
                onClick={() => removal.onRemove(block)}
              >
                Remove
              </Button>
            );
          },
        },
      ]
    : [];
  return (
    <Table
      items={[...blocks]}
      trackBy={getKey}
      columnDefinitions={[...columns, ...removeColumn]}
      loading={loading}
      loadingText={`Loading ${title}`}
      ariaLabels={{ tableLabel: title, selectionGroupLabel: title }}
      header={
        <Header
          variant="h2"
          counter={loading ? undefined : `(${blocks.length})`}
          description={description}
          actions={actions}
        >
          {title}
        </Header>
      }
      empty={<EmptyState title={emptyTitle} description={emptyDescription} />}
      footer={children}
    />
  );
}

interface AddBlockFormProps {
  /** Names the form for screen readers, for example "Add IPv4 CIDR". */
  label: string;
  isSubmitting: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children: ReactNode;
}

/** The form under a BlocksTable, with its own "Save" and "Cancel". */
export function AddBlockForm({
  label,
  isSubmitting,
  onSubmit,
  onCancel,
  children,
}: AddBlockFormProps) {
  function submit(event: FormEvent): void {
    event.preventDefault();
    onSubmit();
  }
  return (
    <form aria-label={label} onSubmit={submit}>
      <SpaceBetween size="m">
        {children}
        <SpaceBetween direction="horizontal" size="xs">
          <Button formAction="none" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" loading={isSubmitting}>
            Save
          </Button>
        </SpaceBetween>
      </SpaceBetween>
    </form>
  );
}
