import { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteEvaluationJobs } from '../build-assess-queries';
import { DeleteConfirmationModal } from '../components/DeleteConfirmationModal';

interface JobToDelete {
  arn: string;
  name: string;
}

interface DeleteEvaluationJobsModalProps {
  jobs: readonly JobToDelete[];
  onDismiss: () => void;
  /** Called once at least one job was deleted. */
  onDeleted: () => void;
}

/** Built without a capture: BatchDeleteEvaluationJob, each refused job reported on its own. */
export function DeleteEvaluationJobsModal({
  jobs,
  onDismiss,
  onDeleted,
}: DeleteEvaluationJobsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteJobs = useDeleteEvaluationJobs();
  const subject = jobs.length === 1 ? (jobs[0]?.name ?? '') : `${jobs.length} evaluation jobs`;
  const nameOf = (arn: string) => jobs.find((job) => job.arn === arn)?.name ?? arn;

  function confirm(): void {
    deleteJobs.mutate(
      jobs.map((job) => job.arn),
      {
        onSuccess: (result) => {
          for (const failure of result.errors) {
            reportError(
              new ApiError(400, failure.code ?? 'UNKNOWN_ERROR', failure.message ?? 'Not deleted.'),
              `Failed to delete evaluation job ${nameOf(failure.arn)}`,
            );
          }
          if (result.deleted.length > 0) {
            notify({
              type: 'success',
              content:
                result.deleted.length === 1
                  ? `Evaluation job ${nameOf(result.deleted[0]?.arn ?? '')} deleted.`
                  : `${result.deleted.length} evaluation jobs deleted.`,
            });
            onDeleted();
          }
        },
        onError: (error) => reportError(error, 'Failed to delete evaluation jobs'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <DeleteConfirmationModal
      title={`Delete ${jobs.length === 1 ? 'evaluation job ' : ''}${subject}?`}
      isDeleting={deleteJobs.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      Delete <b>{subject}</b>? The results in S3 are kept. You can&apos;t undo this action.
    </DeleteConfirmationModal>
  );
}
