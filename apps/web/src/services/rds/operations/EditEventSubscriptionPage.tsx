import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import { formFromSubscription, toSubscriptionInput } from './event-subscription-form';
import { EventSubscriptionFormPage } from './EventSubscriptionFormPage';
import { useEventSubscription, useModifyEventSubscription } from './operations-queries';

/**
 * Built without a capture: the create form with the name fixed. The AWS documentation names
 * the save button "Edit" (docs/screens/rds-operations.md "Edit event subscription").
 */
export function EditEventSubscriptionPage() {
  const name = useParams().name ?? '';
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const subscription = useEventSubscription(name);
  const modifySubscription = useModifyEventSubscription();

  if (subscription.isPending) return <LoadingState text="Loading event subscription" />;
  if (isNotFound(subscription.error)) {
    return (
      <NotFoundState
        title="Event subscription not found"
        message={`The event subscription ${name} does not exist.`}
        backHref={rdsPaths.eventSubscriptions}
        backText="Go to Event subscriptions"
      />
    );
  }
  if (subscription.error) {
    return (
      <ResourceErrorAlert
        error={subscription.error}
        resourceLabel="event subscription"
        onRetry={() => void subscription.refetch()}
      />
    );
  }

  return (
    <EventSubscriptionFormPage
      title="Edit event subscription"
      initialState={formFromSubscription(subscription.data)}
      submitLabel="Edit"
      isSubmitting={modifySubscription.isPending}
      isEdit
      onCancel={() => navigate(rdsPaths.eventSubscriptions)}
      onSubmit={(state) =>
        modifySubscription.mutate(
          { name, input: toSubscriptionInput(state) },
          {
            onSuccess: () => {
              notify({
                type: 'success',
                content: `Successfully modified event subscription ${name}.`,
              });
              navigate(rdsPaths.eventSubscriptions);
            },
            onError: (error) => reportError(error, 'Failed to modify event subscription'),
          },
        )
      }
    />
  );
}
