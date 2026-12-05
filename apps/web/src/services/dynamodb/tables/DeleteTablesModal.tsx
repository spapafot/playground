import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteTables } from '../dynamodb-queries';
import type { TableSummary } from '../dynamodb-types';

const CONFIRMATION_TEXT = 'confirm';
const FIELD_LABEL = 'To confirm the deletion, type "confirm" in the box.';

interface DeleteTablesModalProps {
  tables: TableSummary[];
  onDismiss: () => void;
  /** Called with the names of the tables that were deleted. */
  onDeleted: (tableNames: string[]) => void;
}

function formatTitle(tableCount: number): string {
  return tableCount === 1 ? 'Delete table' : `Delete ${tableCount} tables`;
}

function TableNames({ tables }: { tables: TableSummary[] }) {
  return (
    <ul>
      {tables.map((table) => (
        <li key={table.name}>
          <Box variant="strong">{table.name}</Box>
        </li>
      ))}
    </ul>
  );
}

/** Mount only while open. Deletion-protected tables block the whole deletion. */
export function DeleteTablesModal({ tables, onDismiss, onDeleted }: DeleteTablesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteTables = useDeleteTables();
  const title = formatTitle(tables.length);
  const protectedTables = tables.filter((table) => table.deletionProtection);
  const description = "Delete the following table(s)? You can't undo this action.";

  function confirmDelete(): void {
    deleteTables.mutate(
      tables.map((table) => table.name),
      {
        onSuccess: ({ deleted, failed }) => {
          for (const tableName of deleted) {
            notify({ type: 'success', content: `Deleting the ${tableName} table.` });
          }
          for (const { tableName, error } of failed) {
            reportError(error, `Failed to delete the ${tableName} table`);
          }
          if (deleted.length > 0) {
            onDeleted(deleted);
          }
        },
        onError: (error) => reportError(error, 'Failed to delete tables'),
        onSettled: onDismiss,
      },
    );
  }

  if (protectedTables.length > 0) {
    return (
      <Modal
        visible
        header={title}
        closeAriaLabel="Close dialog"
        onDismiss={onDismiss}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={onDismiss}>
                Cancel
              </Button>
              <Button variant="primary" disabled>
                Delete
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <Box variant="span">{description}</Box>
          <TableNames tables={tables} />
          {protectedTables.map((table) => (
            <Alert key={table.name} type="warning">
              Deletion protection is turned on for {table.name}. Turn it off before deleting the
              table.
            </Alert>
          ))}
        </SpaceBetween>
      </Modal>
    );
  }

  return (
    <TypedConfirmationModal
      visible
      title={title}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={FIELD_LABEL}
      confirmLabel="Delete"
      loading={deleteTables.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {description}
      <TableNames tables={tables} />
    </TypedConfirmationModal>
  );
}
