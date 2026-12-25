import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { ReservedTags } from '../../../components/ReservedTags';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  toTagMap,
  type TagDraft,
} from '../../../utils/tags';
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
  const putTags = usePutKeyTags(keyId);
  // A refetch while the dialog is open must not count as what the user saw
  const [loaded] = useState(currentTags);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(loaded)));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateKeyTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateKeyTags(tags).some((message) => message !== null)) return;
    if (!hasTagChanges(loaded, toTagMap(tags))) {
      onDismiss();
      return;
    }
    const input = { tags: toTagMap(tags), loaded };
    putTags.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Updated the tags of ${keyId}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Edit tags"
      saving={putTags.isPending}
      error={dialogFailure(putTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <ReservedTags tags={loaded} />
        <TagsEditor
          tags={tags}
          keyErrors={keyErrors}
          onChange={setTags}
          empty="This key has no tags."
          addButtonText="Add tag"
          additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tags.`}
        />
      </SpaceBetween>
    </FormModal>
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
