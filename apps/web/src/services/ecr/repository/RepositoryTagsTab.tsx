import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { useRepositoryTags, useSetRepositoryTags } from '../ecr-queries';

interface ManageTagsModalProps {
  repositoryName: string;
  tags: Record<string, string>;
  onDismiss: () => void;
}

/** Built without a capture, like the SNS one. Mount it only while it is open. */
function ManageTagsModal({ repositoryName, tags: currentTags, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const setTags = useSetRepositoryTags(repositoryName);
  const [tags, setTagDrafts] = useState<TagDraft[]>(() => fromTagMap(currentTags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) return;
    setTags.mutate(toTagMap(tags), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully updated the tags of ${repositoryName}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saveLabel="Save"
      saving={setTags.isPending}
      error={dialogFailure(setTags.error, 'Failed to update tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTagDrafts} />
    </FormModal>
  );
}

/** The repository's "Repository tags" tab, built without a capture. */
export function RepositoryTagsTab({ repositoryName }: { repositoryName: string }) {
  const { data: tags, error, isPending, refetch } = useRepositoryTags(repositoryName);
  const [isManaging, setIsManaging] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;

  return (
    <>
      <TagsTable
        title="Repository tags"
        tags={tags}
        emptyDescription="This repository has no tags."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          repositoryName={repositoryName}
          tags={tags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
