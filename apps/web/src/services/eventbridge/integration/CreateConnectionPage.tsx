import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths } from '../eventbridge-paths';
import { buildCreateConnectionInput, createConnectionFormValues } from './connection-form-model';
import { ConnectionForm } from './ConnectionForm';
import { useCreateConnection } from './integration-queries';

export function CreateConnectionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createConnection = useCreateConnection();
  const [values, setValues] = useState(createConnectionFormValues);

  function create(): void {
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
      values={values}
      opened={null}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      isSaving={createConnection.isPending}
      onSubmit={create}
      onCancel={() => navigate(eventbridgePaths.connections)}
    />
  );
}
