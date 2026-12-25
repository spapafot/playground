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
  type TagDraft,
  toTagMap,
} from '../../../utils/tags';
import { hasTagErrors, toKeyErrors, validateEventBridgeTags } from '../eventbridge-tags';
import type { TagsChange } from '../eventbridge-types';

interface ManageTagsModalProps {
  tags: Readonly<Record<string, string>>;
  saving: UseMutationResult<void, ApiError, TagsChange>;
  successMessage: string;
  validate?: (tags: TagDraft[]) => Array<string | null>;
  onDismiss: () => void;
}

/** The "Manage tags" dialog of the Tags tabs. Mount it only while it is open. */
export function ManageTagsModal({
  tags,
  saving,
  successMessage,
  validate = validateEventBridgeTags,
  onDismiss,
}: ManageTagsModalProps) {
  const { notify } = useNotifications();
  // The page reads the tags again meanwhile, and a tag added elsewhere is not one to remove
  const [loaded] = useState(tags);
  const [drafts, setDrafts] = useState(() => fromTagMap(editableTags(tags)));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validate(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (hasTagErrors(errors)) return;
    const edited = toTagMap(drafts);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    saving.mutate(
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
      saving={saving.isPending}
      // The failure of an earlier dialog is still in the mutation
      error={hasSubmitted ? dialogFailure(saving.error, 'Failed to save tags') : undefined}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loaded} />
        <TagsEditor
          tags={drafts}
          keyErrors={hasSubmitted ? toKeyErrors(errors) : {}}
          empty="No tags associated with this resource."
          onChange={setDrafts}
        />
      </SpaceBetween>
    </FormModal>
  );
}
