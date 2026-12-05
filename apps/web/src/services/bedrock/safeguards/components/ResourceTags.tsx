import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../../components/TagsEditor';
import { TagsTable } from '../../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../../utils/tags';

type Tags = Record<string, string>;

interface ManageTagsModalProps {
  tags: Tags;
  resourceLabel: string;
  mutation: UseMutationResult<void, ApiError, Tags>;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function ManageTagsModal({
  tags: currentTags,
  resourceLabel,
  mutation,
  onDismiss,
}: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [tags, setTags] = useState<TagDraft[]>(() => fromTagMap(currentTags));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(tags) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(tags).some((message) => message !== null)) return;
    mutation.mutate(toTagMap(tags), {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags of the ${resourceLabel} updated.` });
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
            <Button variant="primary" loading={mutation.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <TagsEditor tags={tags} keyErrors={keyErrors} onChange={setTags} />
    </Modal>
  );
}

interface ResourceTagsProps {
  query: UseQueryResult<Tags, ApiError>;
  mutation: UseMutationResult<void, ApiError, Tags>;
  /** "guardrail" or "policy", for the empty text and the flash message. */
  resourceLabel: string;
}

/** A guardrail's or policy's tags with "Manage tags", built without a capture. */
export function ResourceTags({ query, mutation, resourceLabel }: ResourceTagsProps) {
  const [isManaging, setIsManaging] = useState(false);
  const { data: tags, error, isPending, refetch } = query;

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;

  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription={`This ${resourceLabel} has no tags.`}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          tags={tags}
          resourceLabel={resourceLabel}
          mutation={mutation}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
