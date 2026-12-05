import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useGateway, useUpdateGateway } from '../tools-queries';
import type { Gateway } from '../tools-types';
import {
  type GatewayFormValues,
  gatewayFormValues,
  toAuthorizer,
  validateGatewayForm,
} from './gateway-form';
import { GatewayFormFields } from './GatewayFormFields';

const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreGatewayRole';

function EditGatewayForm({ gateway }: { gateway: Gateway }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateGateway = useUpdateGateway(gateway.id);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<GatewayFormValues>(() => gatewayFormValues(gateway));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isResolvingRole, setIsResolvingRole] = useState(false);
  const errors = validateGatewayForm(values);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    let roleArn: string;
    setIsResolvingRole(true);
    try {
      roleArn = await resolveServiceRoleArn(values.role);
      // A retry after a failed create reuses the role instead of creating it again
      const createdRoleArn = roleArn;
      if (values.role.mode === 'new') {
        setValues((current) => ({
          ...current,
          role: { mode: 'existing', roleArn: createdRoleArn },
        }));
      }
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    } finally {
      setIsResolvingRole(false);
    }
    updateGateway.mutate(
      // Leaving the description out clears it
      { description: values.description || undefined, roleArn, authorizer: toAuthorizer(values) },
      {
        onSuccess: (updated) => {
          notify({ type: 'success', content: `Gateway ${updated.name} updated.` });
          navigate(toolsPaths.gateway(updated.id));
        },
        onError: (error) => reportError(error, 'Failed to update gateway'),
      },
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={<Header variant="h1">Edit gateway</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={isResolvingRole || updateGateway.isPending}
            onCancel={() => navigate(toolsPaths.gateway(gateway.id))}
          />
        }
      >
        <GatewayFormFields
          values={values}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
          errors={hasSubmitted ? errors : null}
          defaultRoleName={defaultRoleName}
          isEdit
        />
      </Form>
    </form>
  );
}

/** Built without a capture. UpdateGateway needs the full set again, so the form starts filled. */
export function EditGatewayPage() {
  const { gatewayId = '' } = useParams();
  const { data: gateway, error, isPending, refetch } = useGateway(gatewayId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Gateway not found"
        message={`Gateway ${gatewayId} does not exist in the emulator.`}
        backHref={toolsPaths.gateways()}
        backText="Go to Gateways"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="gateway" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !gateway) return <LoadingState text="Loading gateway" />;
  return <EditGatewayForm gateway={gateway} />;
}
