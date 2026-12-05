import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteDashboards } from './dashboards-queries';

interface DeleteDashboardsModalProps {
  dashboardNames: string[];
  onDeleted: (deletedNames: string[]) => void;
  onDismiss: () => void;
}

/** Delete dashboard(s) confirmation (built without a capture). Mount it only while it is open. */
export function DeleteDashboardsModal({
  dashboardNames,
  onDeleted,
  onDismiss,
}: DeleteDashboardsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteDashboards = useDeleteDashboards();

  function confirmDelete(): void {
    deleteDashboards.mutate(dashboardNames, {
      onSuccess: ({ succeededNames, failures }) => {
        if (succeededNames.length > 0) {
          notify({
            type: 'success',
            content:
              succeededNames.length === 1
                ? `Successfully deleted dashboard ${succeededNames[0]}.`
                : `Successfully deleted ${succeededNames.length} dashboards.`,
          });
        }
        for (const failure of failures) {
          reportError(failure.error, `Failed to delete dashboard ${failure.name}`);
        }
        onDeleted(succeededNames);
      },
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={dashboardNames.length === 1 ? 'Delete dashboard' : 'Delete dashboards'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={deleteDashboards.isPending} onClick={confirmDelete}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Box variant="p">Are you sure you want to delete the following dashboard(s)?</Box>
      <ul>
        {dashboardNames.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </Modal>
  );
}
