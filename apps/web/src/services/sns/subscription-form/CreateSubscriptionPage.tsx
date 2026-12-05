import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useQueues } from '../../../api/queries';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { subscriptionIdFromArn, topicNameFromArn } from '../sns-format';
import { snsPaths, TOPIC_ARN_SEARCH_PARAM } from '../sns-paths';
import { useCreateSubscription, useTopics } from '../sns-queries';
import { SubscriptionForm } from './SubscriptionForm';
import {
  buildCreateInput,
  createDefaultValues,
  type SubscriptionFormValues,
} from './subscription-form-model';

export function CreateSubscriptionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: topics } = useTopics();
  const { data: queues } = useQueues();
  const createSubscription = useCreateSubscription();
  const prefilledTopicArn = searchParams.get(TOPIC_ARN_SEARCH_PARAM) ?? '';
  const [initialValues] = useState(() => createDefaultValues(prefilledTopicArn));

  function submit(values: SubscriptionFormValues): void {
    const input = buildCreateInput(values);
    createSubscription.mutate(input, {
      onSuccess: ({ arn }) => {
        notify({
          type: 'success',
          content:
            `Subscription to ${topicNameFromArn(input.topicArn)} created successfully. ` +
            `The ID of the subscription is ${subscriptionIdFromArn(arn)}.`,
        });
        navigate(snsPaths.subscription(arn));
      },
      onError: (error) => reportError(error, 'Failed to create subscription'),
    });
  }

  return (
    <SubscriptionForm
      mode="create"
      title="Create subscription"
      submitLabel="Create subscription"
      initialValues={initialValues}
      topics={topics ?? []}
      queues={queues ?? []}
      isSubmitting={createSubscription.isPending}
      onSubmit={submit}
      onCancel={() =>
        navigate(prefilledTopicArn ? snsPaths.topic(prefilledTopicArn) : snsPaths.subscriptions)
      }
    />
  );
}
