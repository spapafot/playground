import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TagsEditor } from '../../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';
import { useSetInferenceProfileTags } from '../inference-queries';

interface ManageProfileTagsModalProps {
  profileId: string;
  profileName: string;
  tags: Readonly<Record<string, string>>;
  onDismiss: () => void;
}

/** Built without a capture: the tags editor in a modal, saved as the whole tag set. */
export function ManageProfileTagsModal({
  profileId,
  profileName,
  tags,
  onDismiss,
}: ManageProfileTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setTags = useSetInferenceProfileTags(profileId);
  const [drafts, setDrafts] = useState<TagDraft[]>(() => fromTagMap(tags));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = validateTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (keyErrors.some((error) => error !== null)) return;
    setTags.mutate(toTagMap(drafts), {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags for inference profile ${profileName} saved.` });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to save tags'),
    });
  }

  return (
    <Modal
      visible
      size="large"
      header="Manage tags"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={setTags.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor
        tags={drafts}
        onChange={setDrafts}
        keyErrors={hasSubmitted ? keyErrors : undefined}
      />
    </Modal>
  );
}
