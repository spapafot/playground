import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { JsonDocumentSection } from '../permissions/JsonDocumentSection';
import { DeleteResourceModal } from './DeleteResourceModal';

interface PolicySectionProps {
  /** For example "Access point policy". */
  title: string;
  description: string;
  policy: string | null;
  /** The page that edits the policy. */
  editPath: string;
  deleteMutation: UseMutationResult<void, ApiError, void>;
}

/** A resource policy with Edit and Delete, as on a bucket's Permissions tab. */
export function PolicySection({
  title,
  description,
  policy,
  editPath,
  deleteMutation,
}: PolicySectionProps) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <>
      <JsonDocumentSection
        title={title}
        description={description}
        placeholder="No policy to display."
        section={{ status: 'ok', value: policy }}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => navigate(editPath)}>Edit</Button>
            <Button disabled={policy === null} onClick={() => setIsDeleting(true)}>
              Delete
            </Button>
          </SpaceBetween>
        }
      />
      {isDeleting && (
        <DeleteResourceModal
          resourceType="policy"
          resourceName="delete"
          successMessage={`Successfully deleted ${title.toLowerCase()}.`}
          mutation={deleteMutation}
          input={undefined}
          onDismiss={() => setIsDeleting(false)}
        >
          Deleting the policy removes every permission it grants. This can&apos;t be undone.
        </DeleteResourceModal>
      )}
    </>
  );
}
