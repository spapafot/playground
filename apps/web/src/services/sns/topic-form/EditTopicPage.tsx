import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { hasTagChanges } from '../../../utils/tags';
import { useDeliveryLoggingRoles } from '../delivery-logging/use-delivery-logging-roles';
import { snsPaths } from '../sns-paths';
import { snsQueryKeys, useTopic, useUpdateTopic } from '../sns-queries';
import type { TopicDetail } from '../sns-types';
import {
  buildEditAttributes,
  buildTags,
  valuesFromTopic,
  type TopicFormValues,
} from './topic-form-model';
import { TopicForm } from './TopicForm';
import { useTopicFormContext } from './use-topic-form-context';

function EditTopicForm({ topic }: { topic: TopicDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const context = useTopicFormContext();
  const updateTopic = useUpdateTopic(topic.arn);
  const loggingRoles = useDeliveryLoggingRoles();
  // Kept from the start: a background refetch must not overwrite what the user is typing, or make
  // a change from elsewhere look like the user's own
  const [openedTopic] = useState(topic);
  const [initialValues] = useState(() => valuesFromTopic(topic));
  const loadedTopic = useLoadedState(snsQueryKeys.topic(topic.arn), topic);
  const [refusedAttributes, setRefusedAttributes] = useState<Record<string, string>>({});

  function close(): void {
    navigate(snsPaths.topic(topic.arn));
  }

  function save(values: TopicFormValues): void {
    const attributes = buildEditAttributes(initialValues, values, context);
    const tags = buildTags(values.tags);
    const changesTags = hasTagChanges(openedTopic.tags, tags);
    if (Object.keys(attributes).length === 0 && !changesTags) {
      close();
      return;
    }
    const { policy, deliveryPolicy } = loadedTopic.state;
    updateTopic.mutate(
      {
        attributes,
        ...(changesTags ? { tags } : {}),
        loaded: { policy, deliveryPolicy, tags: openedTopic.tags },
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Topic ${topic.name} updated successfully.` });
          close();
        },
        onError: (error) => {
          if (loadedTopic.reloadAfter(error)) setRefusedAttributes(attributes);
          else reportError(error, 'Failed to save topic');
        },
      },
    );
  }

  return (
    <TopicForm
      mode="edit"
      title="Edit topic"
      submitLabel="Save changes"
      initialValues={initialValues}
      context={context}
      isSubmitting={updateTopic.isPending || loggingRoles.isPending}
      storedTags={openedTopic.tags}
      notice={
        loadedTopic.hasChanged && (
          <ChangedTopicPolicies
            openedTopic={openedTopic}
            storedTopic={loadedTopic.state}
            refusedAttributes={refusedAttributes}
          />
        )
      }
      onSubmit={(values) => loggingRoles.prepare(values, save)}
      onCancel={close}
    />
  );
}

interface ChangedTopicPoliciesProps {
  openedTopic: TopicDetail;
  storedTopic: TopicDetail;
  /** What the refused save sent. */
  refusedAttributes: Record<string, string>;
}

/** One alert for each policy that the user edits and that was changed elsewhere meanwhile. */
function ChangedTopicPolicies({
  openedTopic,
  storedTopic,
  refusedAttributes,
}: ChangedTopicPoliciesProps) {
  return (
    <SpaceBetween size="s">
      {'Policy' in refusedAttributes && openedTopic.policy !== storedTopic.policy && (
        <ChangedPolicyAlert policyName="access policy" storedPolicy={storedTopic.policy} />
      )}
      {'DeliveryPolicy' in refusedAttributes &&
        openedTopic.deliveryPolicy !== storedTopic.deliveryPolicy && (
          <ChangedPolicyAlert
            policyName="delivery policy"
            storedPolicy={storedTopic.deliveryPolicy}
          />
        )}
    </SpaceBetween>
  );
}

export function EditTopicPage() {
  const { arn: topicArn = '' } = useParams();
  const query = useTopic(topicArn);
  const { error, refetch } = query;
  const topic = freshData(query);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Topic not found"
        message={`The topic ${topicArn} does not exist.`}
        backHref={snsPaths.topics}
        backText="Go to Topics"
      />
    );
  }
  if (error && !topic) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="topic" onRetry={() => void refetch()} />
    );
  }
  if (!topic) {
    return <LoadingState text="Loading topic" />;
  }
  return <EditTopicForm key={topic.arn} topic={topic} />;
}
