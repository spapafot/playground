import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { useSetTableTags, useTable } from '../dynamodb-queries';

const EMPTY_TAGS_TEXT = 'No tags are associated with the resource.';

interface ManageTagsModalProps {
  tableName: string;
  onDismiss: () => void;
}

interface TagsFormProps extends ManageTagsModalProps {
  initialTags: TagDraft[];
}

function TagsForm({ tableName, initialTags, onDismiss }: TagsFormProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setTableTags = useSetTableTags(tableName);
  const [tags, setTags] = useState(initialTags);
  // Errors stay hidden until the first save, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const tagErrors = validateTags(tags);

  function save(): void {
    setHasSubmitted(true);
    if (tagErrors.some((error) => error !== null)) {
      return;
    }
    setTableTags.mutate(toTagMap(tags), {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags updated for the ${tableName} table.` });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to update tags'),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Manage tags"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setTableTags.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor
        tags={tags}
        onChange={setTags}
        keyErrors={hasSubmitted ? tagErrors : {}}
        empty={EMPTY_TAGS_TEXT}
      />
    </Modal>
  );
}

/** Mount only while open. Loads the table itself, so the Tables list can open it too. */
export function ManageTagsModal({ tableName, onDismiss }: ManageTagsModalProps) {
  const { data: table, error, isPending, refetch } = useTable(tableName);

  if (table) {
    return (
      <TagsForm tableName={tableName} initialTags={fromTagMap(table.tags)} onDismiss={onDismiss} />
    );
  }

  return (
    <Modal visible header="Manage tags" closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {isPending && <LoadingState text="Loading tags" />}
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />
      )}
    </Modal>
  );
}
