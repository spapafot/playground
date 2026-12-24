import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  buildUpdateConnectionInput,
  type ConnectionFormValues,
  connectionToFormValues,
} from './connection-form-model';
import { ConnectionForm } from './ConnectionForm';
import { useConnection, useUpdateConnection } from './integration-queries';
import type { ConnectionDetail } from './integration-types';

function EditForm({ connection }: { connection: ConnectionDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateConnection = useUpdateConnection(connection.name);
  // Read once: a refetch after saving must not reset what the user is editing
  const [initialValues] = useState(() => connectionToFormValues(connection));
  const openDetails = () => navigate(eventbridgePaths.connection(connection.name));

  function save(values: ConnectionFormValues): void {
    updateConnection.mutate(buildUpdateConnectionInput(values, initialValues), {
      onSuccess: () => {
        notify({ type: 'success', content: `Connection ${connection.name} was saved.` });
        openDetails();
      },
      onError: (error) => reportError(error, 'Failed to save connection'),
    });
  }

  return (
    <ConnectionForm
      initialValues={initialValues}
      isEdit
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
  if (query.data) return <EditForm connection={query.data} />;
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
