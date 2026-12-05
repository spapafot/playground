import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { TagsEditor } from '../../../components/TagsEditor';
import { fromTagMap, toTagMap } from '../../../utils/tags';
import { hasTagErrors, toKeyErrors, validateEventBridgeTags } from '../eventbridge-tags';

interface ManageTagsModalProps {
  tags: Readonly<Record<string, string>>;
  isSaving: boolean;
  /** Called with the complete new tag set. */
  onSave: (tags: Record<string, string>) => void;
  onDismiss: () => void;
}

/** "Manage tags" dialog of the bus and rule Tags tabs. Mount it only while it is open. */
export function ManageTagsModal({ tags, isSaving, onSave, onDismiss }: ManageTagsModalProps) {
  const [drafts, setDrafts] = useState(() => fromTagMap(tags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateEventBridgeTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (!hasTagErrors(errors)) {
      onSave(toTagMap(drafts));
    }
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
            <Button variant="primary" loading={isSaving} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor
        tags={drafts}
        keyErrors={hasSubmitted ? toKeyErrors(errors) : {}}
        empty="No tags associated with this resource."
        onChange={setDrafts}
      />
    </Modal>
  );
}
