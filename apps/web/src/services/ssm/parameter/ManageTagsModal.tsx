import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  MAX_TAG_COUNT,
  reservedTags,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { useSetTags } from '../ssm-queries';

interface ManageTagsModalProps {
  parameterName: string;
  tags: Record<string, string>;
  onDismiss: () => void;
}

/** Built without a capture. */
export function ManageTagsModal({ parameterName, tags, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const setTags = useSetTags(parameterName);
  // A refresh must not change what the save compares with
  const [loaded] = useState(tags);
  const [drafts, setDrafts] = useState(() => fromTagMap(editableTags(tags)));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((error) => error !== null)) return;
    const edited = toTagMap(drafts);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    setTags.mutate(
      { tags: edited, loaded: editableTags(loaded) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The tags of ${parameterName} were saved.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Manage tags"
      size="large"
      saving={setTags.isPending}
      error={dialogFailure(setTags.error, 'Failed to save the tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loaded} />
        <TagsEditor
          tags={drafts}
          onChange={setDrafts}
          addButtonText="Add tag"
          maxTags={MAX_TAG_COUNT - Object.keys(reservedTags(loaded)).length}
          keyErrors={hasSubmitted ? errors : undefined}
        />
      </SpaceBetween>
    </FormModal>
  );
}
