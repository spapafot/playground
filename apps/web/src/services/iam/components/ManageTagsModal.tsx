import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { editableTags, fromTagMap, hasTagChanges, toTagMap } from '../../../utils/tags';
import { hasTagErrors, toKeyErrors, validateIamTags } from '../iam-tags';
import type { TagsChange } from '../iam-types';

interface ManageTagsModalProps {
  tags: Readonly<Record<string, string>>;
  /** For example useSetRoleTags(roleName). */
  saveTags: UseMutationResult<void, ApiError, TagsChange>;
  onDismiss: () => void;
}

/**
 * "Manage tags" of the role, user and policy Tags tabs (built without a capture). Mount it
 * only while it is open.
 */
export function ManageTagsModal({ tags, saveTags, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  // The page reads the tags again meanwhile, and a tag added elsewhere is not one to remove
  const [loaded] = useState(tags);
  const [drafts, setDrafts] = useState(() => fromTagMap(editableTags(tags)));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateIamTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (hasTagErrors(errors)) return;
    const edited = toTagMap(drafts);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    saveTags.mutate(
      { tags: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Tags saved successfully.' });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saving={saveTags.isPending}
      // The failure of an earlier dialog is still in the mutation
      error={hasSubmitted ? dialogFailure(saveTags.error, 'Failed to save tags') : undefined}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loaded} />
        <TagsEditor
          tags={drafts}
          keyErrors={hasSubmitted ? toKeyErrors(errors) : {}}
          empty="No tags associated with the resource."
          onChange={setDrafts}
        />
      </SpaceBetween>
    </FormModal>
  );
}
