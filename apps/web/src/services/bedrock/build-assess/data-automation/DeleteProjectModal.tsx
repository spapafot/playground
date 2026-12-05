import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteProject } from '../build-assess-queries';
import { DeleteConfirmationModal } from '../components/DeleteConfirmationModal';

interface DeleteProjectModalProps {
  project: { arn: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function DeleteProjectModal({ project, onDismiss, onDeleted }: DeleteProjectModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteProject = useDeleteProject();

  function confirm(): void {
    deleteProject.mutate(project.arn, {
      onSuccess: () => {
        notify({ type: 'success', content: `Project ${project.name} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete project ${project.name}`),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title={`Delete project ${project.name}?`}
      isDeleting={deleteProject.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      Delete the project <b>{project.name}</b>? You can&apos;t undo this action.
    </DeleteConfirmationModal>
  );
}
