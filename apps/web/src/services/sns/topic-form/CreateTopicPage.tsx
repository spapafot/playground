import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeliveryLoggingRoles } from '../delivery-logging/use-delivery-logging-roles';
import { snsPaths } from '../sns-paths';
import { useCreateTopic } from '../sns-queries';
import {
  buildCreateAttributes,
  buildTags,
  createDefaultValues,
  fullTopicName,
  type TopicFormValues,
} from './topic-form-model';
import { TopicForm } from './TopicForm';
import { useTopicFormContext } from './use-topic-form-context';

export function CreateTopicPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const context = useTopicFormContext();
  const createTopic = useCreateTopic();
  const loggingRoles = useDeliveryLoggingRoles();
  const [initialValues] = useState(createDefaultValues);

  function create(values: TopicFormValues): void {
    const name = fullTopicName(values);
    const attributes = buildCreateAttributes(values, context);
    const input = {
      name,
      ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
      ...(values.tags.length > 0 ? { tags: buildTags(values.tags) } : {}),
    };
    createTopic.mutate(input, {
      onSuccess: ({ arn }) => {
        notify({ type: 'success', content: `Topic ${name} created successfully.` });
        navigate(snsPaths.topic(arn));
      },
      onError: (error) => reportError(error, 'Failed to create topic'),
    });
  }

  return (
    <TopicForm
      mode="create"
      title="Create topic"
      submitLabel="Create topic"
      initialValues={initialValues}
      context={context}
      isSubmitting={createTopic.isPending || loggingRoles.isPending}
      onSubmit={(values) => loggingRoles.prepare(values, create)}
      onCancel={() => navigate(snsPaths.topics)}
    />
  );
}
