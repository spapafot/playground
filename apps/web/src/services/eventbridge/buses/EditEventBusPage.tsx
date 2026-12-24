import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { useEventBus, useUpdateEventBus } from '../eventbridge-queries';
import type { EventBusDetail } from '../eventbridge-types';
import {
  buildEventBusSettings,
  type EventBusFormValues,
  eventBusToFormValues,
} from './event-bus-form-model';
import { EventBusForm } from './EventBusForm';

function EditForm({ eventBus }: { eventBus: EventBusDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateEventBus = useUpdateEventBus(eventBus.name);
  // Read once: a refetch must not reset what the user is editing, and a save sends the difference
  const [initialValues] = useState(() => eventBusToFormValues(eventBus));
  const openDetails = () => navigate(eventbridgePaths.eventBus(eventBus.name));

  function save(values: EventBusFormValues): void {
    const edit = {
      settings: buildEventBusSettings(values),
      loaded: buildEventBusSettings(initialValues),
    };
    if (isSameValue(edit.settings, edit.loaded)) {
      openDetails();
      return;
    }
    updateEventBus.mutate(edit, {
      onSuccess: () => {
        notify({ type: 'success', content: `Event bus ${eventBus.name} was saved.` });
        openDetails();
      },
      onError: (error) => reportError(error, 'Failed to save event bus'),
    });
  }

  return (
    <EventBusForm
      mode="edit"
      initialValues={initialValues}
      isSaving={updateEventBus.isPending}
      onSubmit={save}
      onCancel={openDetails}
    />
  );
}

export function EditEventBusPage() {
  const { bus = '' } = useParams();
  const query = useEventBus(bus);

  const eventBus = freshData(query);

  // The form brings its own heading
  if (eventBus) return <EditForm eventBus={eventBus} />;
  return (
    <ResourcePage
      resourceType="event bus"
      name={bus}
      query={query}
      backHref={eventbridgePaths.eventBuses}
      backText="Event buses"
    >
      {() => <LoadingState text="Loading event bus" />}
    </ResourcePage>
  );
}
