import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { useDeleteDashboard } from './storage-lens-queries';

interface DeleteDashboardModalProps {
  dashboardName: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteDashboardModal({
  dashboardName,
  onDismiss,
  onDeleted,
}: DeleteDashboardModalProps) {
  const deleteDashboard = useDeleteDashboard();

  return (
    <DeleteResourceModal
      resourceType="dashboard"
      resourceName={dashboardName}
      mutation={deleteDashboard}
      input={dashboardName}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Deleting a dashboard can&apos;t be undone. Your buckets and their objects stay as they are.
    </DeleteResourceModal>
  );
}
