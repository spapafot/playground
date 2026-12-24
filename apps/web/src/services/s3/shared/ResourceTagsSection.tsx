import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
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
  toTagMap,
  validateTags,
} from '../../../utils/tags';
import type { TagMap, TagsChange } from '../s3-types';

interface ResourceTagsSectionProps {
  /** For example "access point". */
  resourceType: string;
  tags: TagMap;
  mutation: UseMutationResult<void, ApiError, TagsChange>;
}

/** The "Manage tags" dialog. Mount it only while it is open, with the loaded tags. */
export function ManageTagsModal({
  tags,
  mutation,
  onDismiss,
}: Omit<ResourceTagsSectionProps, 'resourceType'> & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  // The page reads the tags again meanwhile, and a tag added elsewhere is not one to remove
  const [loaded] = useState(tags);
  const [drafts, setDrafts] = useState(() => fromTagMap(editableTags(tags)));
  const [isValidated, setIsValidated] = useState(false);
  const errors = validateTags(drafts);

  function save(): void {
    setIsValidated(true);
    if (errors.some((error) => error !== null)) return;
    const edited = toTagMap(drafts);
    if (!hasTagChanges(loaded, edited)) {
      onDismiss();
      return;
    }
    mutation.mutate(
      { tags: edited, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Successfully edited tags.' });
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
      error={dialogFailure(mutation.error, 'Failed to edit tags')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <ReservedTags tags={loaded} />
        <TagsEditor tags={drafts} keyErrors={isValidated ? errors : []} onChange={setDrafts} />
      </SpaceBetween>
    </FormModal>
  );
}

/** A resource's tags with "Manage tags", which edits the whole set in a dialog. */
export function ResourceTagsSection({ resourceType, tags, mutation }: ResourceTagsSectionProps) {
  const [isEditing, setIsEditing] = useState(false);

  function openEdit(): void {
    // Otherwise the dialog opens with the error of the last try
    mutation.reset();
    setIsEditing(true);
  }

  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription={`No tags associated with this ${resourceType}.`}
        actions={<Button onClick={openEdit}>Manage tags</Button>}
      />
      {isEditing && (
        <ManageTagsModal tags={tags} mutation={mutation} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}
