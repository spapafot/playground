import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import { EMPTY_SUBSCRIPTION_FORM, toSubscriptionInput } from './event-subscription-form';
import { EventSubscriptionFormPage } from './EventSubscriptionFormPage';
import { useCreateEventSubscription } from './operations-queries';

/** Built without a capture (docs/screens/rds-operations.md "Create event subscription"). */
export function CreateEventSubscriptionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createSubscription = useCreateEventSubscription();

  return (
    <EventSubscriptionFormPage
      title="Create event subscription"
      initialState={EMPTY_SUBSCRIPTION_FORM}
      submitLabel="Create"
      isSubmitting={createSubscription.isPending}
      isEdit={false}
      onCancel={() => navigate(rdsPaths.eventSubscriptions)}
      onSubmit={(state) =>
        createSubscription.mutate(
          { name: state.name, ...toSubscriptionInput(state) },
          {
            onSuccess: (subscription) => {
              notify({
                type: 'success',
                content: `Successfully created event subscription ${subscription.name}.`,
              });
              navigate(rdsPaths.eventSubscriptions);
            },
            onError: (error) => reportError(error, 'Failed to create event subscription'),
          },
        )
      }
    />
  );
}
