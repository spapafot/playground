import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';

interface DeleteGroupsModalProps<Group> {
  /** For example "DB subnet group"; the title and messages add an "s" for several. */
  resourceLabel: string;
  groups: readonly Group[];
  nameOf: (group: Group) => string;
  deleteGroup: (group: Group) => Promise<void>;
  onDismiss: () => void;
  /** Called with the groups that were deleted, even when others failed. */
  onDeleted: (deleted: Group[]) => void;
}

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/**
 * Deletes the groups one by one (built without a capture). A group still in use answers 409;
 * its message is reported and the other groups are still deleted. Mount it only while open.
 */
export function DeleteGroupsModal<Group>({
  resourceLabel,
  groups,
  nameOf,
  deleteGroup,
  onDismiss,
  onDeleted,
}: DeleteGroupsModalProps<Group>) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isDeleting, setIsDeleting] = useState(false);
  const isSeveral = groups.length > 1;

  async function confirmDelete(): Promise<void> {
    setIsDeleting(true);
    const deleted: Group[] = [];
    for (const group of groups) {
      try {
        await deleteGroup(group);
        deleted.push(group);
      } catch (error) {
        reportError(toApiError(error), `Failed to delete ${resourceLabel} ${nameOf(group)}`);
      }
    }
    const [firstDeleted] = deleted;
    if (firstDeleted !== undefined) {
      notify({
        type: 'success',
        content:
          deleted.length === 1
            ? `Successfully deleted ${resourceLabel} ${nameOf(firstDeleted)}.`
            : `Successfully deleted ${deleted.length} ${resourceLabel}s.`,
      });
    }
    setIsDeleting(false);
    onDeleted(deleted);
    onDismiss();
  }

  return (
    <Modal
      visible
      header={isSeveral ? `Delete ${groups.length} ${resourceLabel}s?` : `Delete ${resourceLabel}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={isDeleting} onClick={() => void confirmDelete()}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="span">
          {isSeveral
            ? `These ${resourceLabel}s are deleted permanently:`
            : `This ${resourceLabel} is deleted permanently:`}
        </Box>
        <ul>
          {groups.map((group, index) => (
            // Names repeat across DB and DB cluster parameter groups, so the index is part of the key
            <li key={`${index}-${nameOf(group)}`}>
              <Box variant="strong">{nameOf(group)}</Box>
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </Modal>
  );
}
