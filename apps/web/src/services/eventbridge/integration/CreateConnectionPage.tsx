import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  buildCreateConnectionInput,
  type ConnectionFormValues,
  createConnectionFormValues,
} from './connection-form-model';
import { ConnectionForm } from './ConnectionForm';
import { useCreateConnection } from './integration-queries';

export function CreateConnectionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createConnection = useCreateConnection();
  const [initialValues] = useState(createConnectionFormValues);

  function create(values: ConnectionFormValues): void {
    const input = buildCreateConnectionInput(values);
    createConnection.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Connection ${input.name} was created successfully.` });
        navigate(eventbridgePaths.connection(input.name));
      },
      onError: (error) => reportError(error, 'Failed to create connection'),
    });
  }

  return (
    <ConnectionForm
      initialValues={initialValues}
      isEdit={false}
      isSaving={createConnection.isPending}
      onSubmit={create}
      onCancel={() => navigate(eventbridgePaths.connections)}
    />
  );
}
