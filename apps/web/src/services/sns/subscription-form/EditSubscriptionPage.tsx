import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { useQueues } from '../../../api/queries';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { subscriptionIdFromArn } from '../sns-format';
import { snsPaths } from '../sns-paths';
import { useSubscription, useUpdateSubscription } from '../sns-queries';
import type { SubscriptionDetail } from '../sns-types';
import { SubscriptionForm } from './SubscriptionForm';
import {
  buildAttributeChanges,
  valuesFromSubscription,
  type SubscriptionFormValues,
} from './subscription-form-model';

function EditSubscriptionForm({ subscription }: { subscription: SubscriptionDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: queues } = useQueues();
  const subscriptionArn = subscription.arn ?? '';
  const updateSubscription = useUpdateSubscription(subscriptionArn);
  // Prefilled once: a background refetch must not overwrite what the user is typing.
  const [initialValues] = useState(() => valuesFromSubscription(subscription));
  const subscriptionId = subscriptionIdFromArn(subscriptionArn);

  function submit(values: SubscriptionFormValues): void {
    updateSubscription.mutate(buildAttributeChanges(values, subscription), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Subscription ${subscriptionId} updated successfully.`,
        });
        navigate(snsPaths.subscription(subscriptionArn));
      },
      onError: (error) => reportError(error, 'Failed to save subscription'),
    });
  }

  return (
    <SubscriptionForm
      mode="edit"
      title="Edit subscription"
      submitLabel="Save changes"
      initialValues={initialValues}
      topics={[]}
      queues={queues ?? []}
      isSubmitting={updateSubscription.isPending}
      onSubmit={submit}
      onCancel={() => navigate(snsPaths.subscription(subscriptionArn))}
    />
  );
}

export function EditSubscriptionPage() {
  const { arn: subscriptionArn = '' } = useParams();
  const { data: subscription, error, isPending, refetch } = useSubscription(subscriptionArn);

  if (isPending) {
    return <LoadingState text="Loading subscription" />;
  }
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Subscription not found"
        message={`The subscription ${subscriptionArn} does not exist.`}
        backHref={snsPaths.subscriptions}
        backText="Back to Subscriptions"
      />
    );
  }
  if (!subscription) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="subscription"
        onRetry={() => void refetch()}
      />
    );
  }
  return <EditSubscriptionForm key={subscriptionArn} subscription={subscription} />;
}
