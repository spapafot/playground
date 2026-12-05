import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import { useSetLogGroupTags } from '../logs-queries';
import type { LogGroupDetail } from '../logs-types';

interface ManageLogGroupTagsModalProps {
  logGroup: LogGroupDetail;
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function ManageLogGroupTagsModal({ logGroup, onDismiss }: ManageLogGroupTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setTags = useSetLogGroupTags(logGroup.name);
  const [tags, setTagDrafts] = useState<TagDraft[]>(() => fromTagMap(logGroup.tags));
  // Errors stay hidden until the first save, then follow every edit.
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) {
      return;
    }
    setTags.mutate(toTagMap(tags), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Tags for log group ${logGroup.name} updated successfully.`,
        });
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
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={setTags.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor
        tags={tags}
        keyErrors={keyErrors}
        empty="No tags are associated with this log group."
        onChange={setTagDrafts}
      />
    </Modal>
  );
}
