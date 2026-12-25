import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  toTagMap,
  validateTags,
  type TagDraft,
} from '../../../utils/tags';

export type TagMap = Record<string, string>;

/** The tags of the dialog, and those that it was opened with: only the difference is saved. */
export interface TagsChange {
  tags: TagMap;
  loaded: TagMap;
}

interface ManageTagsModalProps {
  /** Such as "metric stream". */
  resourceType: string;
  tags: TagMap;
  mutation: UseMutationResult<void, ApiError, TagsChange>;
  successMessage: string;
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function ManageTagsModal({
  resourceType,
  tags,
  mutation,
  successMessage,
  onDismiss,
}: ManageTagsModalProps) {
  const { notify } = useNotifications();
  // The page reads the tags again meanwhile, and a tag added elsewhere is not one to remove
  const [loaded] = useState(tags);
  const [drafts, setDrafts] = useState<TagDraft[]>(() => fromTagMap(editableTags(tags)));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((message) => message !== null)) return;
    const edited = toTagMap(drafts);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    mutation.mutate(
      { tags: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successMessage });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saveLabel="Save"
      saving={mutation.isPending}
      // The failure of an earlier dialog is still in the mutation
      error={hasSubmitted ? dialogFailure(mutation.error, 'Failed to update tags') : undefined}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loaded} />
        <TagsEditor
          tags={drafts}
          keyErrors={hasSubmitted ? errors : []}
          empty={`No tags are associated with this ${resourceType}.`}
          onChange={setDrafts}
        />
      </SpaceBetween>
    </FormModal>
  );
}
