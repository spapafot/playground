import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../api/client';
import { dialogFailure } from '../../components/dialog-failure';
import { FormModal } from '../../components/FormModal';
import { LoadingState } from '../../components/LoadingState';
import { ReservedTags } from '../../components/ReservedTags';
import { ResourceErrorAlert } from '../../components/ResourceErrorAlert';
import { TagsEditor } from '../../components/TagsEditor';
import { TagsTable } from '../../components/TagsTable';
import { useFormFlash } from '../../shell/use-form-flash';
import { changedFields } from '../../utils/changed-fields';
import { editableTags, fromTagMap, toTagMap, validateTags } from '../../utils/tags';
import { useApiTags, useSetApiTags } from './apigateway-queries';
import type { SaveTagsInput, TaggableApiKind } from './apigateway-types';

interface ApiTagsProps {
  kind: TaggableApiKind;
  apiId: string;
  /** For the success flash; the ID while the API loads. */
  apiName: string;
}

type SetTagsMutation = UseMutationResult<void, ApiError, SaveTagsInput>;

interface ManageTagsModalProps {
  /** For the success flash. */
  resourceName: string;
  tags: Record<string, string>;
  setTags: SetTagsMutation;
  onDismiss: () => void;
}

/** Built without a capture, like the other Manage tags dialogs. Mount it only while open. */
function ManageTagsModal({ resourceName, tags, setTags, onDismiss }: ManageTagsModalProps) {
  const flash = useFormFlash('apigateway-shared-manage-tags-modal');
  const [allTags] = useState(tags);
  const loaded = editableTags(allTags);
  const [drafts, setDrafts] = useState(() => fromTagMap(loaded));
  // Errors stay hidden until the first save, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = validateTags(drafts);

  function save(): void {
    setHasSubmitted(true);
    if (keyErrors.some((message) => message !== null)) return;
    const changes = changedFields({ tags: loaded }, { tags: toTagMap(drafts) });
    if (!changes.tags) {
      onDismiss();
      return;
    }
    const input = { tags: changes.tags, loaded };
    setTags.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(`Successfully updated the tags of ${resourceName}.`);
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
      <SpaceBetween size="l">
        <ReservedTags tags={allTags} />
        <TagsEditor
          tags={drafts}
          keyErrors={hasSubmitted ? keyErrors : undefined}
          onChange={setDrafts}
        />
      </SpaceBetween>
    </FormModal>
  );
}

interface ResourceTagsProps {
  tags: Record<string, string>;
  resourceName: string;
  setTags: SetTagsMutation;
  emptyDescription: string;
}

/** A "Tags" container with Manage tags, for a resource whose tags are already loaded. */
export function ResourceTags({ tags, resourceName, setTags, emptyDescription }: ResourceTagsProps) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription={emptyDescription}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          resourceName={resourceName}
          tags={tags}
          setTags={setTags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}

/** The "Tags" container of an HTTP or REST API, built without a capture. */
export function ApiTags({ kind, apiId, apiName }: ApiTagsProps) {
  const { data: tags, error, isPending, refetch } = useApiTags(kind, apiId);
  const setTags = useSetApiTags(kind, apiId);

  if (error) {
    return <ResourceErrorAlert error={error} resourceLabel="tags" onRetry={() => void refetch()} />;
  }
  if (isPending) return <LoadingState text="Loading tags" />;

  return (
    <ResourceTags
      tags={tags}
      resourceName={apiName}
      setTags={setTags}
      emptyDescription="This API has no tags."
    />
  );
}
