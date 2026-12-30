import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  type TagDraft,
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { cloudFrontApi } from '../cloudfront-api';
import { useDistributionChange } from '../cloudfront-queries';
import type { DistributionDetail, Tags } from '../cloudfront-types';

interface ManageTagsModalProps {
  distributionId: string;
  tags: Tags;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function ManageTagsModal({ distributionId, tags: current, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const saveTags = useDistributionChange((change: { tags: Tags; loaded: Tags }) =>
    cloudFrontApi.updateTags(distributionId, change),
  );
  // A refetch while the dialog is open must not count as what the user saw
  const [loaded] = useState(current);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(loaded)));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTags(tags);

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((message) => message !== null)) return;
    if (!hasTagChanges(loaded, toTagMap(tags))) {
      onDismiss();
      return;
    }
    saveTags.mutate(
      { tags: toTagMap(tags), loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'The tags were updated.' });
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
      error={dialogFailure(saveTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <ReservedTags tags={loaded} />
        <TagsEditor tags={tags} keyErrors={hasSubmitted ? errors : []} onChange={setTags} />
      </SpaceBetween>
    </FormModal>
  );
}

export function TagsTab({ distribution }: { distribution: DistributionDetail }) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={distribution.tags}
        emptyDescription="No tags associated with the resource."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          distributionId={distribution.id}
          tags={distribution.tags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
