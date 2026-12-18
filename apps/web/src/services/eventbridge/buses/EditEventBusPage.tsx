import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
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
  // Read once: a refetch after saving must not reset what the user is editing
  const [initialValues] = useState(() => eventBusToFormValues(eventBus));
  const openDetails = () => navigate(eventbridgePaths.eventBus(eventBus.name));

  function save(values: EventBusFormValues): void {
    updateEventBus.mutate(buildEventBusSettings(values), {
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

  // The form brings its own heading
  if (query.data) return <EditForm eventBus={query.data} />;
  return (
    <ResourcePage
      resourceType="event bus"
      name={bus}
      query={query}
      backHref={eventbridgePaths.eventBuses}
      backText="Event buses"
    >
      {() => null}
    </ResourcePage>
  );
}
