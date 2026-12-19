import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import {
  type ServiceRoleChoice,
  serviceRoleError,
  suggestRoleName,
} from '../../../components/service-role';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useApigatewayAccount } from '../apigateway-queries';
import { toCloudWatchRoleInput } from './account-api';
import { useUpdateCloudWatchRole } from './account-queries';

const ROLE_NAME_PREFIX = 'APIGatewayCloudWatchLogsRole';

function EditSettingsForm({ currentRoleArn }: { currentRoleArn: string | null }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdateCloudWatchRole();
  const [choice, setChoice] = useState<ServiceRoleChoice>(() =>
    currentRoleArn
      ? { mode: 'existing', roleArn: currentRoleArn }
      : { mode: 'new', roleName: suggestRoleName(ROLE_NAME_PREFIX) },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const roleError = serviceRoleError(choice);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (roleError) return;
    update.mutate(toCloudWatchRoleInput(choice), {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully updated the settings.' });
        navigate(apigatewayPaths.settings);
      },
      onError: (error) => reportError(error, 'Failed to update the settings'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit settings</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={() => navigate(apigatewayPaths.settings)}
          />
        }
      >
        <Container header={<Header variant="h2">Logging</Header>}>
          <FormField
            label="CloudWatch log role ARN"
            description="A role that API Gateway can assume. A new role gets the permissions to write CloudWatch logs."
          >
            <ServiceRoleField
              value={choice}
              onChange={setChoice}
              defaultRoleName={suggestRoleName(ROLE_NAME_PREFIX)}
              errorText={hasSubmitted ? roleError : null}
              serviceId="apigateway"
              servicePrincipal="apigateway.amazonaws.com"
            />
          </FormField>
        </Container>
      </Form>
    </form>
  );
}

/** Built without a capture: the console's Edit of the CloudWatch log role. */
export function EditSettingsPage() {
  const { data: account, error, isPending, refetch } = useApigatewayAccount();
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="settings" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading settings" />;
  return <EditSettingsForm currentRoleArn={account.cloudwatchRoleArn} />;
}
