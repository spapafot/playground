import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useQueues } from '../../../api/queries';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { subscriptionIdFromArn } from '../sns-format';
import { snsPaths } from '../sns-paths';
import { snsQueryKeys, useSubscription, useUpdateSubscription } from '../sns-queries';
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
  // Kept from the start: a background refetch must not overwrite what the user is typing, or make
  // a change from elsewhere look like the user's own
  const [openedSubscription] = useState(subscription);
  const [initialValues] = useState(() => valuesFromSubscription(subscription));
  const loadedSubscription = useLoadedState(
    snsQueryKeys.subscription(subscriptionArn),
    subscription,
  );
  const subscriptionId = subscriptionIdFromArn(subscriptionArn);

  function close(): void {
    navigate(snsPaths.subscription(subscriptionArn));
  }

  function submit(values: SubscriptionFormValues): void {
    const attributes = buildAttributeChanges(values, openedSubscription);
    if (Object.keys(attributes).length === 0) {
      close();
      return;
    }
    const { filterPolicy } = loadedSubscription.state;
    updateSubscription.mutate(
      { attributes, loaded: { filterPolicy } },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Subscription ${subscriptionId} updated successfully.`,
          });
          close();
        },
        onError: (error) => {
          if (!loadedSubscription.reloadAfter(error)) {
            reportError(error, 'Failed to save subscription');
          }
        },
      },
    );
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
      notice={
        loadedSubscription.hasChanged && (
          <ChangedPolicyAlert
            policyName="filter policy"
            storedPolicy={loadedSubscription.state.filterPolicy}
          />
        )
      }
      onSubmit={submit}
      onCancel={close}
    />
  );
}

export function EditSubscriptionPage() {
  const { arn: subscriptionArn = '' } = useParams();
  const query = useSubscription(subscriptionArn);
  const { error, refetch } = query;
  const subscription = freshData(query);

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
  if (error && !subscription) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="subscription"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!subscription) {
    return <LoadingState text="Loading subscription" />;
  }
  return <EditSubscriptionForm key={subscriptionArn} subscription={subscription} />;
}
