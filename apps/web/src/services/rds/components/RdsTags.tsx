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
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import { useRdsTags, useSaveRdsTags } from '../rds-queries';

interface ManageTagsModalProps {
  resourceArn: string;
  resourceName: string;
  tags: Record<string, string>;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function ManageTagsModal({ resourceArn, resourceName, tags, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const saveTags = useSaveRdsTags();
  // The tags are read again meanwhile, and one that was added elsewhere is not one to remove
  const [loaded] = useState(tags);
  const [drafts, setDrafts] = useState(() => fromTagMap(editableTags(loaded)));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = validateTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (keyErrors.some((message) => message !== null)) return;
    const edited = toTagMap(drafts);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    saveTags.mutate(
      { resourceArn, tags: fromTagMap(edited), loaded: fromTagMap(loaded) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated the tags of ${resourceName}.` });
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
      saving={saveTags.isPending}
      error={dialogFailure(saveTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loaded} />
        <TagsEditor
          tags={drafts}
          keyErrors={hasSubmitted ? keyErrors : undefined}
          onChange={setDrafts}
        />
      </SpaceBetween>
    </FormModal>
  );
}

interface RdsTagsProps {
  resourceArn: string;
  resourceName: string;
  /** For example "This snapshot has no tags." */
  emptyDescription: string;
}

/** The "Tags" of an RDS resource with "Manage tags" (built without a capture). */
export function RdsTags({ resourceArn, resourceName, emptyDescription }: RdsTagsProps) {
  const { data, error, isPending, refetch } = useRdsTags(resourceArn);
  const [isManaging, setIsManaging] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;

  const tags = toTagMap(data);
  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription={emptyDescription}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          resourceArn={resourceArn}
          resourceName={resourceName}
          tags={tags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
