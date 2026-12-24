import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications } from '../../../shell/notifications';
import { priorityError } from './batch-job-priority';
import { useCancelBatchJob, useRunBatchJob, useSetBatchJobPriority } from './batch-jobs-queries';

interface JobModalProps {
  title: string;
  confirmLabel: string;
  isPending: boolean;
  error: ApiError | null;
  onConfirm: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

function JobModal({
  title,
  confirmLabel,
  isPending,
  error,
  onConfirm,
  onDismiss,
  children,
}: JobModalProps) {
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
            <Button variant="primary" loading={isPending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        {children}
        {error && <Alert type="error">{error.message}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}

interface BatchJobModalProps {
  id: string;
  onDismiss: () => void;
}

export function RunBatchJobModal({ id, onDismiss }: BatchJobModalProps) {
  const { notify } = useNotifications();
  const runJob = useRunBatchJob();

  return (
    <JobModal
      title="Run job"
      confirmLabel="Run job"
      isPending={runJob.isPending}
      error={runJob.error}
      onDismiss={onDismiss}
      onConfirm={() =>
        runJob.mutate(id, {
          onSuccess: () => {
            notify({ type: 'success', content: `Job ${id} is ready to run.` });
            onDismiss();
          },
        })
      }
    >
      <Box variant="p">
        The job runs its operation on every object of its object list. You can&apos;t undo the
        changes it makes.
      </Box>
    </JobModal>
  );
}

export function CancelBatchJobModal({ id, onDismiss }: BatchJobModalProps) {
  const { notify } = useNotifications();
  const cancelJob = useCancelBatchJob();

  return (
    <JobModal
      title="Cancel job"
      confirmLabel="Cancel job"
      isPending={cancelJob.isPending}
      error={cancelJob.error}
      onDismiss={onDismiss}
      onConfirm={() =>
        cancelJob.mutate(id, {
          onSuccess: () => {
            notify({ type: 'success', content: `Job ${id} has been canceled.` });
            onDismiss();
          },
        })
      }
    >
      <Box variant="p">
        A canceled job can&apos;t be run again. Tasks that already ran keep their result.
      </Box>
    </JobModal>
  );
}

export function UpdatePriorityModal({
  id,
  priority,
  onDismiss,
}: BatchJobModalProps & { priority: number }) {
  const { notify } = useNotifications();
  const setPriority = useSetBatchJobPriority();
  const [openedPriority] = useState(priority);
  const [text, setText] = useState(String(openedPriority));
  const errorText = priorityError(text);

  return (
    <JobModal
      title="Update priority"
      confirmLabel="Update priority"
      isPending={setPriority.isPending}
      error={setPriority.error}
      onDismiss={onDismiss}
      onConfirm={() => {
        if (errorText) return;
        if (Number(text) === openedPriority) {
          onDismiss();
          return;
        }
        setPriority.mutate(
          { id, priority: Number(text) },
          {
            onSuccess: () => {
              notify({ type: 'success', content: `Updated the priority of job ${id}.` });
              onDismiss();
            },
          },
        );
      }}
    >
      <FormField
        label="New priority"
        description="Higher numbers indicate higher priority."
        errorText={errorText}
      >
        <Input inputMode="numeric" value={text} onChange={({ detail }) => setText(detail.value)} />
      </FormField>
    </JobModal>
  );
}
