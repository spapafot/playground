import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  type ApiDestinationFormValues,
  apiDestinationToFormValues,
  buildApiDestinationSettings,
} from './api-destination-form-model';
import { ApiDestinationForm } from './ApiDestinationForm';
import { useApiDestination, useUpdateApiDestination } from './integration-queries';
import type { ApiDestinationDetail } from './integration-types';
import { useDestinationConnection } from './use-destination-connection';

function EditForm({ destination }: { destination: ApiDestinationDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const connection = useDestinationConnection();
  const updateApiDestination = useUpdateApiDestination(destination.name);
  // Read once: a refetch must not reset the edits, and a save sends the difference from this
  const [initialValues] = useState(() => apiDestinationToFormValues(destination));
  const openDetails = () => navigate(eventbridgePaths.apiDestination(destination.name));

  async function save(values: ApiDestinationFormValues): Promise<void> {
    const connectionArn = await connection.resolveConnectionArn(values);
    if (connectionArn === null) return;
    const settings = buildApiDestinationSettings(values, connectionArn);
    const loaded = buildApiDestinationSettings(initialValues, initialValues.connectionArn);
    if (isSameValue(settings, loaded)) {
      openDetails();
      return;
    }
    const edit = { ...settings, loaded };
    updateApiDestination.mutate(edit, {
      onSuccess: () => {
        notify({ type: 'success', content: `API destination ${destination.name} was saved.` });
        openDetails();
      },
      onError: (error) => reportError(error, 'Failed to save API destination'),
    });
  }

  return (
    <ApiDestinationForm
      initialValues={initialValues}
      isEdit
      isSaving={connection.isPending || updateApiDestination.isPending}
      onSubmit={(values) => void save(values)}
      onCancel={openDetails}
    />
  );
}

export function EditApiDestinationPage() {
  const { name = '' } = useParams();
  const query = useApiDestination(name);

  // The form brings its own heading
  const destination = freshData(query);
  if (destination) return <EditForm destination={destination} />;
  return (
    <ResourcePage
      resourceType="API destination"
      name={name}
      query={query}
      backHref={eventbridgePaths.apiDestinations}
      backText="API destinations"
    >
      {() => <LoadingState text="Loading API destination" />}
    </ResourcePage>
  );
}
