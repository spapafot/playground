import Button from '@cloudscape-design/components/button';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import type { TagMap } from './clusters-types';

// ECS adds tags under aws: (aws:ecs:serviceName on a service's tasks) and refuses changes to them
const SYSTEM_TAG_PREFIX = 'aws:';

function userTags(tags: TagMap): TagMap {
  return Object.fromEntries(
    Object.entries(tags).filter(([key]) => !key.startsWith(SYSTEM_TAG_PREFIX)),
  );
}

interface ManageTagsModalProps {
  resourceName: string;
  tags: TagMap;
  saveTags: UseMutationResult<void, ApiError, TagMap>;
  onDismiss: () => void;
}

/** Built without a capture. Mount it only while it is open. */
function ManageTagsModal({ resourceName, tags, saveTags, onDismiss }: ManageTagsModalProps) {
  const { notify } = useNotifications();
  const [drafts, setDrafts] = useState<TagDraft[]>(() => fromTagMap(userTags(tags)));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const keyErrors = hasSubmitted ? validateTags(drafts) : [];

  function save(): void {
    setHasSubmitted(true);
    if (validateTags(drafts).some((message) => message !== null)) return;
    saveTags.mutate(toTagMap(drafts), {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags of ${resourceName} have been updated.` });
        onDismiss();
      },
    });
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
      <TagsEditor
        tags={drafts}
        keyErrors={keyErrors}
        onChange={setDrafts}
        addButtonText="Add tag"
      />
    </FormModal>
  );
}

interface ResourceTagsTabProps {
  resourceName: string;
  tags: TagMap;
  saveTags: UseMutationResult<void, ApiError, TagMap>;
  /** Disables Manage tags with this reason, for a resource whose tags can no longer change. */
  manageDisabledReason?: string;
}

/** The Tags tab of the cluster, service and task pages. */
export function ResourceTagsTab({
  resourceName,
  tags,
  saveTags,
  manageDisabledReason,
}: ResourceTagsTabProps) {
  const [isManaging, setIsManaging] = useState(false);

  function openManageTags(): void {
    // The page holds the save, so the error of the last opening would still be there
    saveTags.reset();
    setIsManaging(true);
  }

  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription="No tags to display."
        actions={
          <Button
            disabled={manageDisabledReason !== undefined}
            disabledReason={manageDisabledReason}
            onClick={openManageTags}
          >
            Manage tags
          </Button>
        }
      />
      {isManaging && (
        <ManageTagsModal
          resourceName={resourceName}
          tags={tags}
          saveTags={saveTags}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
