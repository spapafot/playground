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
  const connection = useDestinationConnection();
  const createApiDestination = useCreateApiDestination();
  const [initialValues] = useState(createApiDestinationFormValues);

  async function create(values: ApiDestinationFormValues): Promise<void> {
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
      initialValues={initialValues}
      isEdit={false}
      isSaving={connection.isPending || createApiDestination.isPending}
      onSubmit={(values) => void create(values)}
      onCancel={() => navigate(eventbridgePaths.apiDestinations)}
    />
  );
}
