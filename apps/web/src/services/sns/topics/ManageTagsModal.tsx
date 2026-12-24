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
  toTagMap,
  validateTags,
  type TagDraft,
} from '../../../utils/tags';
import { useSetTopicTags } from '../sns-queries';
import type { TopicDetail } from '../sns-types';

interface ManageTagsModalProps {
  topic: TopicDetail;
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function ManageTagsModal({ topic, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const setTopicTags = useSetTopicTags(topic.arn);
  // The page reads the topic again meanwhile, and a tag added elsewhere is not one to remove
  const [loadedTags] = useState(topic.tags);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(topic.tags)));
  // Errors stay hidden until the first save, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) {
      return;
    }
    const editedTags = toTagMap(tags);
    if (!hasTagChanges(loadedTags, editedTags)) {
      onDismiss();
      return;
    }
    setTopicTags.mutate(
      { tags: editedTags, loaded: loadedTags },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Tags for topic ${topic.name} updated successfully.`,
          });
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
      saving={setTopicTags.isPending}
      error={dialogFailure(setTopicTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loadedTags} />
        <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTags} />
      </SpaceBetween>
    </FormModal>
  );
}
