import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { InfoLink } from '../../../components/InfoLink';
import { isReservedTagKey } from '../../../utils/tags';
import { usePutBucketTags } from '../s3-queries';
import type { TagMap } from '../s3-types';
import { AddTagModal } from './AddTagModal';
import { DeleteTagsModal } from './DeleteTagsModal';

interface TagRow {
  tagKey: string;
  tagValue: string;
}

type OpenModal = 'add' | 'delete' | null;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TagRow>[] = [
  { id: 'key', header: 'Key', cell: (tag) => tag.tagKey, isRowHeader: true },
  { id: 'value', header: 'Value - optional', cell: (tag) => tag.tagValue || EMPTY_VALUE },
];

function toTagRows(tags: TagMap): TagRow[] {
  return Object.entries(tags)
    .map(([tagKey, tagValue]) => ({ tagKey, tagValue }))
    .sort((first, second) => first.tagKey.localeCompare(second.tagKey));
}

function withoutKeys(tags: TagMap, removedKeys: string[]): TagMap {
  return Object.fromEntries(Object.entries(tags).filter(([key]) => !removedKeys.includes(key)));
}

interface UserDefinedTagsTableProps {
  bucketName: string;
  tags: TagMap;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function UserDefinedTagsTable({
  bucketName,
  tags,
  isRefreshing,
  onRefresh,
}: UserDefinedTagsTableProps) {
  const { notify } = useNotifications();
  const putTags = usePutBucketTags(bucketName);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  const rows = toTagRows(tags);
  // A refresh can drop tags that were selected, so the selection is narrowed to what exists.
  const selectedRows = rows.filter((row) => selectedKeys.includes(row.tagKey));
  const deletedKeys = selectedRows.map((row) => row.tagKey);

  const error = dialogFailure(putTags.error, 'Failed to edit tags');

  function openDialog(modal: OpenModal): void {
    // An earlier failure must not greet the next attempt
    putTags.reset();
    setOpenModal(modal);
  }

  function saveTags(nextTags: TagMap, successText: string): void {
    putTags.mutate(
      { tags: nextTags, loaded: tags },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successText });
          setSelectedKeys([]);
          setOpenModal(null);
        },
      },
    );
  }

  const addTagButton = <Button onClick={() => openDialog('add')}>Add new tag</Button>;

  return (
    <>
      <Table
        variant="embedded"
        items={rows}
        columnDefinitions={COLUMN_DEFINITIONS}
        trackBy="tagKey"
        selectionType="multi"
        selectedItems={selectedRows}
        // AWS refuses to delete the tags it set itself
        isItemDisabled={(row) => isReservedTagKey(row.tagKey)}
        onSelectionChange={({ detail }) =>
          setSelectedKeys(detail.selectedItems.map((row) => row.tagKey))
        }
        ariaLabels={{
          tableLabel: 'User-defined tags',
          selectionGroupLabel: 'Tag selection',
          allItemsSelectionLabel: () => 'Select all tags',
          itemSelectionLabel: (_selection, row) => `Select tag ${row.tagKey}`,
        }}
        header={
          <Header
            variant="h3"
            counter={`(${rows.length})`}
            info={<InfoLink topic="user-defined tags" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh tags"
                  loading={isRefreshing}
                  onClick={onRefresh}
                />
                <Button disabled={selectedRows.length === 0} onClick={() => openDialog('delete')}>
                  Delete
                </Button>
                {addTagButton}
              </SpaceBetween>
            }
          >
            User-defined tags
          </Header>
        }
        empty={
          <EmptyState
            title="No tags"
            description="There are no user-defined tags associated with this bucket."
            action={addTagButton}
          />
        }
      />
      {openModal === 'add' && (
        <AddTagModal
          existingTags={tags}
          isSaving={putTags.isPending}
          error={error}
          onDismiss={() => setOpenModal(null)}
          onSave={(tagKey, tagValue) =>
            saveTags({ ...tags, [tagKey]: tagValue }, `Successfully added tag "${tagKey}".`)
          }
        />
      )}
      {openModal === 'delete' && (
        <DeleteTagsModal
          tagKeys={deletedKeys}
          isDeleting={putTags.isPending}
          error={error}
          onDismiss={() => setOpenModal(null)}
          onConfirm={() => saveTags(withoutKeys(tags, deletedKeys), 'Successfully deleted tags.')}
        />
      )}
    </>
  );
}
