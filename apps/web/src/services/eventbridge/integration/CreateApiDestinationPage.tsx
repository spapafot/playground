import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  type ApiDestinationFormValues,
  buildCreateApiDestinationInput,
  createApiDestinationFormValues,
} from './api-destination-form-model';
import { ApiDestinationForm } from './ApiDestinationForm';
import { useCreateApiDestination } from './integration-queries';
import { useDestinationConnection } from './use-destination-connection';

export function CreateApiDestinationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createApiDestination = useCreateApiDestination();
  const [values, setValues] = useState(createApiDestinationFormValues);
  const change = (changes: Partial<ApiDestinationFormValues>) =>
    setValues((current) => ({ ...current, ...changes }));
  const connection = useDestinationConnection(change);

  async function create(): Promise<void> {
    const connectionArn = await connection.resolveConnectionArn(values);
    if (connectionArn === null) return;
    const input = buildCreateApiDestinationInput(values, connectionArn);
    createApiDestination.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `API destination ${input.name} was created successfully.`,
        });
        navigate(eventbridgePaths.apiDestination(input.name));
      },
      onError: (error) => reportError(error, 'Failed to create API destination'),
    });
  }

  return (
    <ApiDestinationForm
      values={values}
      onChange={change}
      isEdit={false}
      isSaving={connection.isPending || createApiDestination.isPending}
      onSubmit={() => void create()}
      onCancel={() => navigate(eventbridgePaths.apiDestinations)}
    />
  );
}
