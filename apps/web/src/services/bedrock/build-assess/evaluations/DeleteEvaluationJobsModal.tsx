import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteEvaluationJobs } from '../build-assess-queries';
import type { EvaluationJobSummary } from '../build-assess-types';
import { jobColumns } from './evaluation-job-columns';

interface DeleteEvaluationJobsModalProps {
  jobs: readonly EvaluationJobSummary[];
  describeSource: (job: EvaluationJobSummary) => string;
  onDismiss: () => void;
  /** Called once at least one job was deleted. */
  onDeleted: () => void;
}

/** Each job that Bedrock refuses to delete is reported on its own. Mount it only while open. */
export function DeleteEvaluationJobsModal({
  jobs,
  describeSource,
  onDismiss,
  onDeleted,
}: DeleteEvaluationJobsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteJobs = useDeleteEvaluationJobs();
  const { items, collectionProps } = useCollection(jobs, { sorting: {} });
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
    <Modal
      visible
      size="large"
      onDismiss={onDismiss}
      header="Delete evaluations"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteJobs.isPending} onClick={confirm}>
                Delete evaluations
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box>
          Are you sure you want to delete the following <b>{jobs.length}</b> jobs?
        </Box>
        <Table
          {...collectionProps}
          variant="container"
          items={items}
          trackBy="arn"
          wrapLines
          columnDefinitions={jobColumns(describeSource)}
          ariaLabels={{ tableLabel: 'Evaluation jobs to delete' }}
          header={
            <Header variant="h2" description="Delete action once performed cannot be undone.">
              Delete request for the following evaluation jobs:
            </Header>
          }
        />
        <SpaceBetween size="s">
          <Box fontWeight="bold">Deleted resources</Box>
          <Alert type="warning">
            The evaluation job and all of its settings and its place on the Console evaluation jobs
            table.
          </Alert>
        </SpaceBetween>
        <SpaceBetween size="s">
          <Box fontWeight="bold">Retained resources</Box>
          <Alert type="success">
            <ul>
              <li>Data in your Amazon S3 buckets</li>
              <li>Any logs and events that were created under your AWS account</li>
              <li>Your IAM roles</li>
            </ul>
          </Alert>
        </SpaceBetween>
      </SpaceBetween>
    </Modal>
  );
}
