import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths } from '../eventbridge-paths';
import { useCreateEventBus } from '../eventbridge-queries';
import { buildCreateEventBusInput, createEventBusFormValues } from './event-bus-form-model';
import { EventBusForm, type RejectedBusName } from './EventBusForm';

const HTTP_CONFLICT = 409;

export function CreateEventBusPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createEventBus = useCreateEventBus();
  const [values, setValues] = useState(createEventBusFormValues);
  const [rejectedName, setRejectedName] = useState<RejectedBusName | null>(null);

  function create(): void {
    const input = buildCreateEventBusInput(values);
    createEventBus.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Event bus ${input.name} was created successfully.`,
        });
        navigate(eventbridgePaths.eventBus(input.name));
      },
      onError: (error) => {
        if (error.status === HTTP_CONFLICT) {
          setRejectedName({ name: input.name, message: error.message });
          return;
        }
        reportError(error, 'Failed to create event bus');
      },
    });
  }

  return (
    <EventBusForm
      mode="create"
      values={values}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      isSaving={createEventBus.isPending}
      rejectedName={rejectedName}
      onSubmit={create}
      onCancel={() => navigate(eventbridgePaths.eventBuses)}
    />
  );
}
