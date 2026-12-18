import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { useDeleteTableDashboard } from './table-dashboards-queries';

interface DeleteTableDashboardModalProps {
  dashboardName: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteTableDashboardModal({
  dashboardName,
  onDismiss,
  onDeleted,
}: DeleteTableDashboardModalProps) {
  const deleteDashboard = useDeleteTableDashboard();

  return (
    <DeleteResourceModal
      resourceType="dashboard"
      resourceName={dashboardName}
      mutation={deleteDashboard}
      input={dashboardName}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Deleting a dashboard can&apos;t be undone. Your table buckets and their tables stay as they
      are.
    </DeleteResourceModal>
  );
}
