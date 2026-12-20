import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { useSetAlarmTags } from './alarms-queries';

interface ManageAlarmTagsModalProps {
  alarmName: string;
  tags: Readonly<Record<string, string>>;
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function ManageAlarmTagsModal({ alarmName, tags, onDismiss }: ManageAlarmTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setTags = useSetAlarmTags(alarmName);
  const [drafts, setDrafts] = useState<TagDraft[]>(() => fromTagMap(tags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(drafts) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(drafts).some((message) => message !== null)) return;
    setTags.mutate(toTagMap(drafts), {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags for alarm ${alarmName} updated successfully.` });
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
        tags={drafts}
        keyErrors={keyErrors}
        empty="No tags are associated with this alarm."
        onChange={setDrafts}
      />
    </Modal>
  );
}
