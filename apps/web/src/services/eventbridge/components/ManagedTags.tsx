import Button from '@cloudscape-design/components/button';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TagsTable } from '../../../components/TagsTable';
import type { TagDraft } from '../../../utils/tags';
import type { TagsChange } from '../eventbridge-types';
import { ManageTagsModal } from './ManageTagsModal';

interface ManagedTagsProps {
  /** Names the resource in the success message, for example "pipe orders". */
  resourceLabel: string;
  tags: Readonly<Record<string, string>>;
  saving: UseMutationResult<void, ApiError, TagsChange>;
  /** For a service with rules of its own. One entry per tag: its error, or null. */
  validate?: (tags: TagDraft[]) => Array<string | null>;
}

/** The Tags tab: the table and its "Manage tags" dialog. */
export function ManagedTags({ resourceLabel, tags, saving, validate }: ManagedTagsProps) {
  const [isManaging, setIsManaging] = useState(false);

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
          saving={saving}
          validate={validate}
          successMessage={`Tags for ${resourceLabel} were saved.`}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}
