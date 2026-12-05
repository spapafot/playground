import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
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
  const reportError = useReportError();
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
      onError: (error) => reportError(error, 'Failed to update tags'),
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
            <Button variant="primary" loading={setTags.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTagDrafts} />
    </Modal>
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
