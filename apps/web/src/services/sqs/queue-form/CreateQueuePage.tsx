import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useCreateQueue } from '../../../api/mutations';
import { useQueues } from '../../../api/queries';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { sqsPaths } from '../sqs-paths';
import {
  buildQueueAttributes,
  buildTags,
  createDefaultValues,
  type QueueFormValues,
} from './queue-form-model';
import { QueueForm } from './QueueForm';
import { useQueueFormContext } from './use-queue-form-context';

export function CreateQueuePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const context = useQueueFormContext();
  const { data: queues } = useQueues();
  const createQueue = useCreateQueue();
  const [initialValues] = useState(createDefaultValues);

  function submit(values: QueueFormValues): void {
    const name = values.name.trim();
    const input = {
      name,
      attributes: buildQueueAttributes({ ...values, name }, 'create', context),
      ...(values.tags.length > 0 ? { tags: buildTags(values.tags) } : {}),
    };
    createQueue.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Queue ${name} created successfully.` });
        navigate(sqsPaths.queue(name));
      },
      onError: (error) => reportError(error, 'Failed to create queue'),
    });
  }

  return (
    <QueueForm
      mode="create"
      title="Create queue"
      submitLabel="Create queue"
      initialValues={initialValues}
      context={context}
      candidateQueues={queues ?? []}
      isSubmitting={createQueue.isPending}
      onSubmit={submit}
      onCancel={() => navigate(sqsPaths.queues)}
    />
  );
}
