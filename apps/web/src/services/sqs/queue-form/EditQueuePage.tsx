import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useUpdateQueue } from '../../../api/mutations';
import { queryKeys, useQueue, useQueues } from '../../../api/queries';
import type { QueueDetail } from '../../../api/types';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { hasTagChanges } from '../../../utils/tags';
import { sqsPaths } from '../sqs-paths';
import {
  buildAttributeChanges,
  buildTags,
  valuesFromQueue,
  type QueueFormValues,
} from './queue-form-model';
import { QueueForm } from './QueueForm';
import { useQueueFormContext } from './use-queue-form-context';

/** The settings that SQS replaces as a whole, as the alert about a change names them. */
const POLICY_NAMES = {
  Policy: 'access policy',
  RedriveAllowPolicy: 'redrive allow policy',
  RedrivePolicy: 'dead-letter queue',
};

interface ChangedQueuePoliciesProps {
  openedQueue: QueueDetail;
  storedQueue: QueueDetail;
  /** What the refused save sent. */
  refusedAttributes: Record<string, string>;
}

/** One alert for each policy that the user edits and that was changed elsewhere meanwhile. */
function ChangedQueuePolicies({
  openedQueue,
  storedQueue,
  refusedAttributes,
}: ChangedQueuePoliciesProps) {
  return (
    <SpaceBetween size="s">
      {Object.entries(POLICY_NAMES)
        .filter(
          ([attribute]) =>
            attribute in refusedAttributes &&
            openedQueue.attributes[attribute] !== storedQueue.attributes[attribute],
        )
        .map(([attribute, policyName]) => (
          <ChangedPolicyAlert
            key={attribute}
            policyName={policyName}
            storedPolicy={storedQueue.attributes[attribute] ?? null}
          />
        ))}
    </SpaceBetween>
  );
}

function EditQueueForm({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const context = useQueueFormContext();
  const { data: queues } = useQueues();
  const updateQueue = useUpdateQueue(queue.name);
  // Kept from the start: a background refetch must not overwrite what the user is typing, or make
  // a change from elsewhere look like the user's own
  const [openedQueue] = useState(queue);
  const [initialValues] = useState(() => valuesFromQueue(queue, context));
  const loadedQueue = useLoadedState(queryKeys.queue(queue.name), queue);
  const [refusedAttributes, setRefusedAttributes] = useState<Record<string, string>>({});

  function close(): void {
    navigate(sqsPaths.queue(queue.name));
  }

  function submit(values: QueueFormValues): void {
    const attributes = buildAttributeChanges(
      initialValues,
      values,
      context,
      openedQueue.attributes,
    );
    const tags = buildTags(values.tags);
    const changesTags = hasTagChanges(openedQueue.tags, tags);
    if (Object.keys(attributes).length === 0 && !changesTags) {
      close();
      return;
    }
    updateQueue.mutate(
      {
        attributes,
        ...(changesTags ? { tags } : {}),
        loaded: { attributes: loadedQueue.state.attributes, tags: openedQueue.tags },
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Queue ${queue.name} updated successfully.` });
          close();
        },
        onError: (error) => {
          if (loadedQueue.reloadAfter(error)) setRefusedAttributes(attributes);
          else reportError(error, 'Failed to save queue');
        },
      },
    );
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
      storedTags={openedQueue.tags}
      notice={
        loadedQueue.hasChanged && (
          <ChangedQueuePolicies
            openedQueue={openedQueue}
            storedQueue={loadedQueue.state}
            refusedAttributes={refusedAttributes}
          />
        )
      }
      onSubmit={submit}
      onCancel={close}
    />
  );
}

export function EditQueuePage() {
  const { name: queueName = '' } = useParams();
  const query = useQueue(queueName);
  const { error, refetch } = query;
  const queue = freshData(query);

  if (error && !queue) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="queue" onRetry={() => void refetch()} />
    );
  }
  if (!queue) {
    return <LoadingState text="Loading queue" />;
  }
  return <EditQueueForm key={queue.name} queue={queue} />;
}
