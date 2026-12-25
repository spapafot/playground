import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import {
  editErrors,
  formFromSubscription,
  reapplySubscription,
  replacedSettings,
  subscriptionChanges,
} from './event-subscription-form';
import { EventSubscriptionFormPage } from './EventSubscriptionFormPage';
import {
  operationsKeys,
  useEventSubscription,
  useModifyEventSubscription,
} from './operations-queries';
import type { EventSubscription } from './operations-types';

function EditForm({ openedWith }: { openedWith: EventSubscription }) {
  const { name } = openedWith;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifySubscription = useModifyEventSubscription();
  const {
    state: stored,
    opened,
    values,
    change,
    hasChanged,
    reloadAfter,
  } = useEditForm(
    operationsKeys.subscription(name),
    openedWith,
    formFromSubscription,
    reapplySubscription,
  );
  const replaced = replacedSettings(values, stored);

  function submit(): void {
    const input = subscriptionChanges(values, stored);
    if (!input) {
      navigate(rdsPaths.eventSubscriptions);
      return;
    }
    modifySubscription.mutate(
      { name, input },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully modified event subscription ${name}.` });
          navigate(rdsPaths.eventSubscriptions);
        },
        onError: (error) => {
          if (!reloadAfter(error)) reportError(error, 'Failed to modify event subscription');
        },
      },
    );
  }

  return (
    <EventSubscriptionFormPage
      title="Edit event subscription"
      state={values}
      onChange={change}
      errors={editErrors(values, opened)}
      alert={
        hasChanged && (
          <ChangedElsewhereAlert setting="The event subscription">
            {values.hasLostChoice &&
              'Only the sources and event categories that you chose are gone, because the source type is another one now. '}
            The settings that you left alone now show the new values.
            {replaced.length > 0 && ` Saving again replaces these: ${replaced.join('; ')}.`}
          </ChangedElsewhereAlert>
        )
      }
      submitLabel="Edit"
      isSubmitting={modifySubscription.isPending}
      isEdit
      onCancel={() => navigate(rdsPaths.eventSubscriptions)}
      onSubmit={submit}
    />
  );
}

/**
 * Built without a capture: the create form with the name fixed. The AWS documentation names
 * the save button "Edit" (docs/screens/rds-operations.md "Edit event subscription").
 */
export function EditEventSubscriptionPage() {
  const name = useParams().name ?? '';
  const subscription = useEventSubscription(name);
  const openedWith = freshData(subscription);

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
  if (subscription.error && !openedWith) {
    return (
      <ResourceErrorAlert
        error={subscription.error}
        resourceLabel="event subscription"
        onRetry={() => void subscription.refetch()}
      />
    );
  }

  if (!openedWith) return <LoadingState text="Loading event subscription" />;
  return <EditForm openedWith={openedWith} />;
}
