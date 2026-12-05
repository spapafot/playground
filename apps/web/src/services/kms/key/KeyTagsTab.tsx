import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap, type TagDraft } from '../../../utils/tags';
import { useKeyTags, usePutKeyTags } from '../kms-queries';
import { validateKeyTags } from '../kms-validation';

interface EditTagsModalProps {
  keyId: string;
  tags: Record<string, string>;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function EditTagsModal({ keyId, tags: currentTags, onDismiss }: EditTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const putTags = usePutKeyTags(keyId);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(currentTags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateKeyTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateKeyTags(tags).some((message) => message !== null)) return;
    putTags.mutate(toTagMap(tags), {
      onSuccess: () => {
        notify({ type: 'success', content: `Updated the tags of ${keyId}.` });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to update tags'),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Edit tags"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={putTags.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor
        tags={tags}
        keyErrors={keyErrors}
        onChange={setTags}
        empty="This key has no tags."
        addButtonText="Add tag"
        additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tags.`}
      />
    </Modal>
  );
}

/** Built without a capture. */
export function KeyTagsTab({ keyId, editable }: { keyId: string; editable: boolean }) {
  const { data: tags, error, isPending, refetch } = useKeyTags(keyId);
  const [isEditing, setIsEditing] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;

  return (
    <>
      <TagsTable
        title="Tags"
        tags={tags}
        emptyDescription="This key has no tags."
        actions={
          <Button disabled={!editable} onClick={() => setIsEditing(true)}>
            Edit
          </Button>
        }
      />
      {isEditing && (
        <EditTagsModal keyId={keyId} tags={tags} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}
