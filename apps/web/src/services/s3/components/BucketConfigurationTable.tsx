import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import type { Section } from '../s3-types';
import { DeleteConfigurationsModal } from './DeleteConfigurationsModal';
import { SettingContainer } from './SettingContainer';

export interface BucketConfigurationTableProps<Item> {
  bucketName: string;
  title: string;
  description: string;
  /** What all rows share, for example a role; shown between the header and the rows. */
  details?: ReactNode;
  section: Section<Item[]>;
  /** What one row is, for example "event notification". */
  itemLabel: string;
  getName: (item: Item) => string;
  columnDefinitions: TableProps.ColumnDefinition<Item>[];
  createLabel: string;
  createPath: string;
  editPath: (name: string) => string;
  deleteItems: (names: string[]) => Promise<unknown>;
  empty: { title: string; description: string };
  /** Buttons between Delete and Create that need the selected rows. */
  selectionActions?: (selectedItems: Item[]) => ReactNode;
  /** Why nothing can be created while the bucket's other settings rule it out. */
  createDisabledReason?: string;
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/**
 * The table of one kind of named configuration on a bucket (event notifications, lifecycle rules
 * and so on) with the console's Edit, Delete and Create buttons.
 */
export function BucketConfigurationTable<Item>({
  bucketName,
  title,
  description,
  details,
  section,
  itemLabel,
  getName,
  columnDefinitions,
  createLabel,
  createPath,
  editPath,
  deleteItems,
  empty,
  selectionActions,
  createDisabledReason,
}: BucketConfigurationTableProps<Item>) {
  const navigate = useNavigate();
  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  // The names live in the modal's own state: the rows are gone before the modal closes
  const [namesToDelete, setNamesToDelete] = useState<string[] | null>(null);

  if (section.status !== 'ok') {
    return (
      <SettingContainer title={title} description={description} section={section}>
        {() => null}
      </SettingContainer>
    );
  }

  const items = section.value;
  const selectedItems = items.filter((item) => selectedNames.includes(getName(item)));
  const [selectedItem] = selectedItems;
  const createButton = (
    <Button
      disabled={createDisabledReason !== undefined}
      disabledReason={createDisabledReason}
      onClick={() => navigate(createPath)}
    >
      {createLabel}
    </Button>
  );

  return (
    <>
      <Table
        items={items}
        columnDefinitions={columnDefinitions}
        trackBy={getName}
        selectionType="multi"
        selectedItems={selectedItems}
        onSelectionChange={({ detail }) => setSelectedNames(detail.selectedItems.map(getName))}
        ariaLabels={{
          tableLabel: title,
          selectionGroupLabel: `${title} selection`,
          allItemsSelectionLabel: () => `Select all ${itemLabel}s`,
          itemSelectionLabel: (_selection, item) => `Select ${itemLabel} ${getName(item)}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${items.length})`}
            description={description}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  ariaLabel={`Edit ${itemLabel}`}
                  disabled={selectedItems.length !== 1}
                  onClick={() => selectedItem && navigate(editPath(getName(selectedItem)))}
                >
                  Edit
                </Button>
                <Button
                  ariaLabel={`Delete ${itemLabel}`}
                  disabled={selectedItems.length === 0}
                  onClick={() => setNamesToDelete(selectedItems.map(getName))}
                >
                  Delete
                </Button>
                {selectionActions?.(selectedItems)}
                {createButton}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        // The header's description is a paragraph, which can't hold the blocks of the details
        filter={details}
        empty={<EmptyState {...empty} action={createButton} />}
      />
      {namesToDelete && (
        <DeleteConfigurationsModal
          bucketName={bucketName}
          itemLabel={capitalize(itemLabel)}
          names={namesToDelete}
          deleteItems={deleteItems}
          onClose={() => setNamesToDelete(null)}
        />
      )}
    </>
  );
}
