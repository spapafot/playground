import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { ReservedTags } from '../../../components/ReservedTags';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import {
  editableTags,
  fromTagMap,
  hasTagChanges,
  type TagDraft,
  toTagMap,
  validateTagKeys,
} from '../../../utils/tags';
import { useSaveTags, useTags } from '../route53-queries';
import type { TaggedResourceType } from '../route53-types';

interface TagsTabProps {
  resourceType: TaggedResourceType;
  resourceId: string;
}

interface ManageTagsModalProps extends TagsTabProps {
  tags: Record<string, string>;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function ManageTagsModal({
  resourceType,
  resourceId,
  tags: current,
  onDismiss,
}: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const saveTags = useSaveTags(resourceType, resourceId);
  // A refetch while the dialog is open must not count as what the user saw
  const [loaded] = useState(current);
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(editableTags(loaded)));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = validateTagKeys(tags);

  function save(): void {
    setHasSubmitted(true);
    if (keyErrors.some((message) => message !== null)) return;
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
        <TagsEditor
          tags={tags}
          keyErrors={hasSubmitted ? keyErrors : []}
          onChange={setTags}
          addButtonText="Add tag"
          additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tags.`}
        />
      </SpaceBetween>
    </FormModal>
  );
}

/** The tags of a hosted zone or of a health check. */
export function TagsTab({ resourceType, resourceId }: TagsTabProps) {
  const { data: tags, error, isPending, refetch } = useTags(resourceType, resourceId);
  const [isManaging, setIsManaging] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;
  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription="No tags associated with the resource."
        filteringPlaceholder="Search"
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          resourceType={resourceType}
          resourceId={resourceId}
          tags={tags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
