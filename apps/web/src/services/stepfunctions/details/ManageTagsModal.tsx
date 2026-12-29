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
  type TagDraft,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { useSetTags } from '../stepfunctions-queries';
import type { StateMachineDetail } from '../stepfunctions-types';

interface ManageTagsModalProps {
  stateMachine: StateMachineDetail;
  onDismiss: () => void;
}

/** Mount it only while it is open. Built without a capture. */
export function ManageTagsModal({ stateMachine, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const saveTags = useSetTags(stateMachine.name);
  // A refetch must not change what the save compares with
  const [loaded] = useState(stateMachine.tags);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(loaded)));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTags(tags);
  const reservedCount = Object.keys(loaded).length - Object.keys(editableTags(loaded)).length;

  function save(): void {
    setHasSubmitted(true);
    if (errors.some(Boolean)) return;
    const edited = toTagMap(tags);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    saveTags.mutate(
      { tags: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Tags of ${stateMachine.name} updated.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Manage tags"
      size="large"
      saving={saveTags.isPending}
      error={dialogFailure(saveTags.error, 'Failed to update the tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        {reservedCount > 0 && <ReservedTags tags={loaded} />}
        <TagsEditor
          tags={tags}
          keyErrors={hasSubmitted ? errors : []}
          maxTags={MAX_TAG_COUNT - reservedCount}
          onChange={setTags}
        />
      </SpaceBetween>
    </FormModal>
  );
}
