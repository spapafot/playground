import Button from '@cloudscape-design/components/button';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ManageTagsModal } from './ManageTagsModal';

interface ManagedTagsProps {
  /** Names the resource in the success message, for example "pipe orders". */
  resourceLabel: string;
  tags: Readonly<Record<string, string>>;
  /** Saves the complete new tag set. */
  saving: Pick<UseMutationResult<void, ApiError, Record<string, string>>, 'mutate' | 'isPending'>;
}

/** The Tags tab: the table and its "Manage tags" dialog. */
export function ManagedTags({ resourceLabel, tags, saving }: ManagedTagsProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isManaging, setIsManaging] = useState(false);

  function save(changedTags: Record<string, string>): void {
    saving.mutate(changedTags, {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags for ${resourceLabel} were saved.` });
        setIsManaging(false);
      },
      onError: (error) => reportError(error, 'Failed to save tags'),
    });
  }

  return (
    <>
      <TagsTable
        tags={tags}
        emptyDescription="No tags associated with this resource."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          tags={tags}
          isSaving={saving.isPending}
          onSave={save}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
