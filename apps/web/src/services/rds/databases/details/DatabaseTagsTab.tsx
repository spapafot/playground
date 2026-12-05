import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../../components/TagsEditor';
import { TagsTable } from '../../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type TagDraft, validateTags } from '../../../../utils/tags';
import { useRdsTags, useReplaceRdsTags } from '../../rds-queries';
import type { Tag } from '../../rds-types';

interface ManageTagsModalProps {
  resourceArn: string;
  databaseId: string;
  tags: Tag[];
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function ManageTagsModal({
  resourceArn,
  databaseId,
  tags: currentTags,
  onDismiss,
}: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const replaceTags = useReplaceRdsTags();
  const [tags, setTags] = useState<TagDraft[]>(() => currentTags.map((tag) => ({ ...tag })));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) return;
    const cleaned = tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));
    replaceTags.mutate(
      { resourceArn, tags: cleaned },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated the tags of ${databaseId}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to update tags'),
      },
    );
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
            <Button variant="primary" loading={replaceTags.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTags} />
    </Modal>
  );
}

interface DatabaseTagsTabProps {
  resourceArn: string;
  databaseId: string;
}

/** The "Tags" tab of an instance or a cluster, built without a capture. */
export function DatabaseTagsTab({ resourceArn, databaseId }: DatabaseTagsTabProps) {
  const { data: tags, error, isPending, refetch } = useRdsTags(resourceArn);
  const [isManaging, setIsManaging] = useState(false);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;

  return (
    <>
      <TagsTable
        tags={Object.fromEntries(tags.map((tag) => [tag.key, tag.value]))}
        emptyDescription="This database has no tags."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          resourceArn={resourceArn}
          databaseId={databaseId}
          tags={tags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
