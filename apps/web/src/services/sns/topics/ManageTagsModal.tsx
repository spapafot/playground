import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { useUpdateTopic } from '../sns-queries';
import type { TopicDetail } from '../sns-types';

interface ManageTagsModalProps {
  topic: TopicDetail;
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function ManageTagsModal({ topic, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTopic = useUpdateTopic(topic.arn);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(topic.tags));
  // Errors stay hidden until the first save, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) {
      return;
    }
    updateTopic.mutate(
      { attributes: {}, tags: toTagMap(tags) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Tags for topic ${topic.name} updated successfully.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update tags'),
      },
    );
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
            <Button variant="primary" loading={updateTopic.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTags} />
    </Modal>
  );
}
