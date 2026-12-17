import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeliveryLoggingRoles } from '../delivery-logging/use-delivery-logging-roles';
import { snsPaths } from '../sns-paths';
import { useTopic, useUpdateTopic } from '../sns-queries';
import type { TopicDetail } from '../sns-types';
import {
  areTagsEqual,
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
  // Prefilled once: a background refetch must not overwrite what the user is typing.
  const [initialValues] = useState(() => valuesFromTopic(topic));

  function save(values: TopicFormValues): void {
    const attributes = buildEditAttributes(initialValues, values, context);
    const tags = buildTags(values.tags);
    // The tags call replaces the whole set, so it is skipped when nothing changed.
    const update = areTagsEqual(tags, topic.tags) ? { attributes } : { attributes, tags };
    updateTopic.mutate(update, {
      onSuccess: () => {
        notify({ type: 'success', content: `Topic ${topic.name} updated successfully.` });
        navigate(snsPaths.topic(topic.arn));
      },
      onError: (error) => reportError(error, 'Failed to save topic'),
    });
  }

  return (
    <TopicForm
      mode="edit"
      title="Edit topic"
      submitLabel="Save changes"
      initialValues={initialValues}
      context={context}
      isSubmitting={updateTopic.isPending || loggingRoles.isPending}
      onSubmit={(values) => loggingRoles.prepare(values, save)}
      onCancel={() => navigate(snsPaths.topic(topic.arn))}
    />
  );
}

export function EditTopicPage() {
  const { arn: topicArn = '' } = useParams();
  const { data: topic, error, isPending, refetch } = useTopic(topicArn);

  if (isPending) {
    return <LoadingState text="Loading topic" />;
  }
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
  if (!topic) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="topic" onRetry={() => void refetch()} />
    );
  }
  return <EditTopicForm key={topic.arn} topic={topic} />;
}
