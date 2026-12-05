import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useUpdateQueue } from '../../../api/mutations';
import { useQueue, useQueues } from '../../../api/queries';
import type { QueueDetail } from '../../../api/types';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { sqsPaths } from '../sqs-paths';
import {
  areTagsEqual,
  buildQueueAttributes,
  buildTags,
  valuesFromQueue,
  type QueueFormValues,
} from './queue-form-model';
import { QueueForm } from './QueueForm';
import { useQueueFormContext } from './use-queue-form-context';

function EditQueueForm({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const context = useQueueFormContext();
  const { data: queues } = useQueues();
  const updateQueue = useUpdateQueue(queue.name);
  // Prefilled once: a background refetch must not overwrite what the user is typing.
  const [initialValues] = useState(() => valuesFromQueue(queue, context));

  function submit(values: QueueFormValues): void {
    const attributes = buildQueueAttributes(values, 'edit', context, queue.attributes);
    const tags = buildTags(values.tags);
    // The tags call replaces the whole set, so it is skipped when nothing changed.
    const update = areTagsEqual(tags, queue.tags) ? { attributes } : { attributes, tags };
    updateQueue.mutate(update, {
      onSuccess: () => {
        notify({ type: 'success', content: `Queue ${queue.name} updated successfully.` });
        navigate(sqsPaths.queue(queue.name));
      },
      onError: (error) => reportError(error, 'Failed to save queue'),
    });
  }

  return (
    <QueueForm
      mode="edit"
      title={`Edit ${queue.name}`}
      submitLabel="Save"
      initialValues={initialValues}
      context={context}
      candidateQueues={(queues ?? []).filter((candidate) => candidate.name !== queue.name)}
      isSubmitting={updateQueue.isPending}
      onSubmit={submit}
      onCancel={() => navigate(sqsPaths.queue(queue.name))}
    />
  );
}

export function EditQueuePage() {
  const { name: queueName = '' } = useParams();
  const { data: queue, error, isPending, refetch } = useQueue(queueName);

  if (isPending) {
    return <LoadingState text="Loading queue" />;
  }
  if (!queue) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="queue" onRetry={() => void refetch()} />
    );
  }
  return <EditQueueForm key={queue.name} queue={queue} />;
}
