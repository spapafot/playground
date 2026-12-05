import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { fromTagMap, toTagMap } from '../../../utils/tags';
import { hasTagErrors, toKeyErrors, validateIamTags } from '../iam-tags';

interface ManageTagsModalProps {
  tags: Readonly<Record<string, string>>;
  /** Saves the complete new tag set, for example useSetRoleTags(roleName). */
  saveTags: UseMutationResult<void, ApiError, Record<string, string>>;
  onDismiss: () => void;
}

/**
 * "Manage tags" of the role, user and policy Tags tabs (built without a capture). Mount it
 * only while it is open.
 */
export function ManageTagsModal({ tags, saveTags, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [drafts, setDrafts] = useState(() => fromTagMap(tags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateIamTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (hasTagErrors(errors)) return;
    saveTags.mutate(toTagMap(drafts), {
      onSuccess: () => {
        notify({ type: 'success', content: 'Tags saved successfully.' });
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
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={saveTags.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor
        tags={drafts}
        keyErrors={hasSubmitted ? toKeyErrors(errors) : {}}
        empty="No tags associated with the resource."
        onChange={setDrafts}
      />
    </Modal>
  );
}
