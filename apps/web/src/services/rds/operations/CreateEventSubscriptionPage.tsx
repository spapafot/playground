import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import {
  EMPTY_SUBSCRIPTION_FORM,
  toSubscriptionInput,
  validateSubscriptionForm,
} from './event-subscription-form';
import { EventSubscriptionFormPage } from './EventSubscriptionFormPage';
import { useCreateEventSubscription } from './operations-queries';

/** Built without a capture (docs/screens/rds-operations.md "Create event subscription"). */
export function CreateEventSubscriptionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createSubscription = useCreateEventSubscription();
  const [state, setState] = useState(EMPTY_SUBSCRIPTION_FORM);

  return (
    <EventSubscriptionFormPage
      title="Create event subscription"
      state={state}
      onChange={setState}
      errors={validateSubscriptionForm(state, true)}
      submitLabel="Create"
      isSubmitting={createSubscription.isPending}
      isEdit={false}
      onCancel={() => navigate(rdsPaths.eventSubscriptions)}
      onSubmit={() => {
        const input = toSubscriptionInput(state);
        if (!input) return;
        createSubscription.mutate(
          { name: state.name.trim(), ...input },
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
        );
      }}
    />
  );
}
