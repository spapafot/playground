import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  apiDestinationToFormValues,
  buildApiDestinationSettings,
  describeApiDestination,
  reapplyApiDestinationEdits,
} from './api-destination-form-model';
import { ApiDestinationForm } from './ApiDestinationForm';
import { integrationKeys, useApiDestination, useUpdateApiDestination } from './integration-queries';
import type { ApiDestinationDetail } from './integration-types';
import { useDestinationConnection } from './use-destination-connection';

function EditForm({ destination }: { destination: ApiDestinationDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateApiDestination = useUpdateApiDestination(destination.name);
  const { opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    integrationKeys.apiDestination(destination.name),
    destination,
    apiDestinationToFormValues,
    { reapply: reapplyApiDestinationEdits, describe: describeApiDestination },
  );
  const connection = useDestinationConnection(change);
  const openDetails = () => navigate(eventbridgePaths.apiDestination(destination.name));

  async function save(): Promise<void> {
    const connectionArn = await connection.resolveConnectionArn(values);
    if (connectionArn === null) return;
    const settings = buildApiDestinationSettings(values, connectionArn);
    const loaded = buildApiDestinationSettings(opened, opened.connectionArn);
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
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save API destination');
      },
    });
  }

  return (
    <ApiDestinationForm
      values={values}
      onChange={change}
      isEdit
      notice={
        hasChanged && <ChangedFieldsAlert setting="The API destination" replaced={replaced} />
      }
      isSaving={connection.isPending || updateApiDestination.isPending}
      onSubmit={() => void save()}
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
