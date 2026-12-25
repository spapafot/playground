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
  buildConnectionEdit,
  connectionToFormValues,
  describeConnection,
  reapplyConnectionEdits,
} from './connection-form-model';
import { ConnectionForm } from './ConnectionForm';
import { integrationKeys, useConnection, useUpdateConnection } from './integration-queries';
import type { ConnectionDetail } from './integration-types';

function EditForm({ connection }: { connection: ConnectionDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateConnection = useUpdateConnection(connection.name);
  const form = useEditForm(
    integrationKeys.connection(connection.name),
    connection,
    connectionToFormValues,
    { reapply: reapplyConnectionEdits, describe: describeConnection },
  );
  const openDetails = () => navigate(eventbridgePaths.connection(connection.name));

  function save(): void {
    if (isSameValue(form.values, form.opened)) {
      openDetails();
      return;
    }
    updateConnection.mutate(buildConnectionEdit(form.values, form.opened, form.state), {
      onSuccess: () => {
        notify({ type: 'success', content: `Connection ${connection.name} was saved.` });
        openDetails();
      },
      onError: (error) => {
        if (!form.reloadAfter(error)) reportError(error, 'Failed to save connection');
      },
    });
  }

  return (
    <ConnectionForm
      values={form.values}
      opened={form.opened}
      onChange={form.change}
      notice={
        form.hasChanged && <ChangedFieldsAlert setting="The connection" replaced={form.replaced} />
      }
      isSaving={updateConnection.isPending}
      onSubmit={save}
      onCancel={openDetails}
    />
  );
}

export function EditConnectionPage() {
  const { name = '' } = useParams();
  const query = useConnection(name);

  // The form brings its own heading
  const connection = freshData(query);
  if (connection) return <EditForm connection={connection} />;
  return (
    <ResourcePage
      resourceType="connection"
      name={name}
      query={query}
      backHref={eventbridgePaths.connections}
      backText="Connections"
    >
      {() => <LoadingState text="Loading connection" />}
    </ResourcePage>
  );
}
