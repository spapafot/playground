import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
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
  type TagDraft,
} from '../../../utils/tags';
import type { SaveTagsInput, Tags } from '../bedrock-types';
import { validateBedrockTags } from './bedrock-tags';

interface ManageTagsModalProps {
  tags: Tags;
  resourceLabel: string;
  mutation: UseMutationResult<void, ApiError, SaveTagsInput>;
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
  // A refetch while the dialog is open must not count as what the user saw
  const [loaded] = useState(currentTags);
  const [stored] = useState<TagDraft[]>(() => fromTagMap(editableTags(loaded)));
  const [tags, setTags] = useState(stored);
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateBedrockTags(tags, stored);

  function save(): void {
    setHasSubmitted(true);
    if (errors.some((message) => message !== null)) return;
    const edited = toTagMap(tags);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    mutation.mutate(
      { tags: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Tags of the ${resourceLabel} updated.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Manage tags"
      saving={mutation.isPending}
      error={dialogFailure(mutation.error, 'Failed to update tags')}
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

interface ResourceTagsProps {
  query: UseQueryResult<Tags, ApiError>;
  mutation: UseMutationResult<void, ApiError, SaveTagsInput>;
  /** "guardrail" or "Knowledge Base", for the empty text and the flash message. */
  resourceLabel: string;
  /** The text of the console where it was captured. */
  emptyDescription?: string;
}

/** The tags of a Bedrock resource with "Manage tags". */
export function ResourceTags({
  query,
  mutation,
  resourceLabel,
  emptyDescription = `This ${resourceLabel} has no tags.`,
}: ResourceTagsProps) {
  const [isManaging, setIsManaging] = useState(false);
  const { data: tags, error, isPending, refetch } = query;

  if (error && !tags) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending || !tags) return <LoadingState text="Loading tags" />;

  function open(): void {
    // The mutation outlives the dialog: the error of its last try must not greet the next one
    mutation.reset();
    setIsManaging(true);
  }

  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription={emptyDescription}
        actions={<Button onClick={open}>Manage tags</Button>}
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
