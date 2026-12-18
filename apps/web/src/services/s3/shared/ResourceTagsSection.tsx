import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TagsEditor } from '../../../components/TagsEditor';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications } from '../../../shell/notifications';
import { fromTagMap, toTagMap, validateTags } from '../../../utils/tags';
import type { TagMap } from '../s3-types';

interface ResourceTagsSectionProps {
  /** For example "access point". */
  resourceType: string;
  tags: TagMap;
  /** Replaces the whole tag set. */
  mutation: UseMutationResult<void, ApiError, TagMap>;
}

/** The "Manage tags" dialog. Mount it only while it is open, with the loaded tags. */
export function ManageTagsModal({
  tags,
  mutation,
  onDismiss,
}: Omit<ResourceTagsSectionProps, 'resourceType'> & { onDismiss: () => void }) {
  const { notify } = useNotifications();
  const [drafts, setDrafts] = useState(() => fromTagMap(tags));
  const [isValidated, setIsValidated] = useState(false);
  const errors = validateTags(drafts);

  function save(): void {
    setIsValidated(true);
    if (errors.some((error) => error !== null)) return;
    mutation.mutate(toTagMap(drafts), {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully edited tags.' });
        onDismiss();
      },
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
      <SpaceBetween size="m">
        <TagsEditor tags={drafts} keyErrors={isValidated ? errors : []} onChange={setDrafts} />
        {mutation.error && (
          <Alert type="error" header="Failed to edit tags">
            {mutation.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}

/** A resource's tags with "Manage tags", which edits the whole set in a dialog. */
export function ResourceTagsSection({ resourceType, tags, mutation }: ResourceTagsSectionProps) {
  const [isEditing, setIsEditing] = useState(false);

  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription={`No tags associated with this ${resourceType}.`}
        actions={<Button onClick={() => setIsEditing(true)}>Manage tags</Button>}
      />
      {isEditing && (
        <ManageTagsModal tags={tags} mutation={mutation} onDismiss={() => setIsEditing(false)} />
      )}
    </>
  );
}
