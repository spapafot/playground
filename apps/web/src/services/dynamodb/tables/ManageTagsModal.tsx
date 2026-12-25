import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { freshData } from '../../../api/fresh-data';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { ReservedTags } from '../../../components/ReservedTags';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { useSetTableTags, useTable } from '../dynamodb-queries';

const EMPTY_TAGS_TEXT = 'No tags are associated with the resource.';

interface ManageTagsModalProps {
  tableName: string;
  onDismiss: () => void;
}

interface TagsFormProps extends ManageTagsModalProps {
  currentTags: Record<string, string>;
}

function TagsForm({ tableName, currentTags, onDismiss }: TagsFormProps) {
  const { notify } = useNotifications();
  const setTableTags = useSetTableTags(tableName);
  // The table is read again meanwhile, and a tag added elsewhere is not one to remove
  const [loadedTags] = useState(currentTags);
  const [tags, setTags] = useState(() => fromTagMap(editableTags(currentTags)));
  // Errors stay hidden until the first save, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tagErrors = validateTags(tags);

  function save(): void {
    setHasSubmitted(true);
    if (tagErrors.some((error) => error !== null)) {
      return;
    }
    const editedTags = toTagMap(tags);
    if (!hasTagChanges(loadedTags, editedTags)) {
      onDismiss();
      return;
    }
    setTableTags.mutate(
      { tags: editedTags, loaded: loadedTags },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Tags updated for the ${tableName} table.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saving={setTableTags.isPending}
      error={dialogFailure(setTableTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loadedTags} />
        <TagsEditor
          tags={tags}
          onChange={setTags}
          keyErrors={hasSubmitted ? tagErrors : {}}
          empty={EMPTY_TAGS_TEXT}
        />
      </SpaceBetween>
    </FormModal>
  );
}

/** Mount only while open. Loads the table itself, so the Tables list can open it too. */
export function ManageTagsModal({ tableName, onDismiss }: ManageTagsModalProps) {
  const query = useTable(tableName);
  const { error, refetch } = query;
  const table = freshData(query);

  if (table) {
    return <TagsForm tableName={tableName} currentTags={table.tags} onDismiss={onDismiss} />;
  }

  return (
    <Modal visible header="Manage tags" closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />
      ) : (
        <LoadingState text="Loading tags" />
      )}
    </Modal>
  );
}
