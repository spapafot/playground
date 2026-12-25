import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { eventbridgeKeys, useEventBus, useUpdateEventBus } from '../eventbridge-queries';
import type { EventBusDetail } from '../eventbridge-types';
import {
  buildEventBusSettings,
  describeEventBus,
  eventBusToFormValues,
  reapplyEventBusEdits,
} from './event-bus-form-model';
import { EventBusForm } from './EventBusForm';

function EditForm({ eventBus }: { eventBus: EventBusDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateEventBus = useUpdateEventBus(eventBus.name);
  const { opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    eventbridgeKeys.eventBus(eventBus.name),
    eventBus,
    eventBusToFormValues,
    { reapply: reapplyEventBusEdits, describe: describeEventBus },
  );
  const openDetails = () => navigate(eventbridgePaths.eventBus(eventBus.name));

  function save(): void {
    const edit = {
      settings: buildEventBusSettings(values),
      loaded: buildEventBusSettings(opened),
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
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save event bus');
      },
    });
  }

  return (
    <EventBusForm
      mode="edit"
      values={values}
      onChange={change}
      isSaving={updateEventBus.isPending}
      notice={hasChanged && <ChangedFieldsAlert setting="The event bus" replaced={replaced} />}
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
