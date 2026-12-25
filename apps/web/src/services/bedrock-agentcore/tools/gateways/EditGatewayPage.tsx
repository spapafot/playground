import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { rebaseValues } from '../../components/rebase-values';
import {
  resolveServiceRoleArn,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../components/service-role';
import { updateFailure } from '../../components/update-failure';
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { toolsKeys, useGateway, useUpdateGateway } from '../tools-queries';
import type { Gateway } from '../tools-types';
import {
  gatewayChanges,
  type GatewayFormValues,
  gatewayFormValues,
  toUpdateGatewayInput,
  validateGatewayChanges,
} from './gateway-form';
import { GatewayFormFields } from './GatewayFormFields';

const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreGatewayRole';

/** Sends only what the user changed: a gateway can hold settings that this form does not have. */
function EditGatewayForm({ gateway }: { gateway: Gateway }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateGateway = useUpdateGateway(gateway.id);
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(toolsKeys.gateway(gateway.id), gateway);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<GatewayFormValues>(() => gatewayFormValues(gateway));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isResolvingRole, setIsResolvingRole] = useState(false);
  const errors = validateGatewayChanges(opened, values);

  /** The ARN of a role that the user changed. */
  async function resolveRole(role: ServiceRoleChoice): Promise<string> {
    setIsResolvingRole(true);
    try {
      const roleArn = await resolveServiceRoleArn(role);
      // A retry after a failed save reuses the role instead of creating it again
      if (role.mode === 'new') {
        setValues((current) => ({ ...current, role: { mode: 'existing', roleArn } }));
      }
      return roleArn;
    } finally {
      setIsResolvingRole(false);
    }
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    const changes = gatewayChanges(opened, values);
    if (Object.keys(changes).length === 0) {
      navigate(toolsPaths.gateway(gateway.id));
      return;
    }
    let roleArn: string | undefined;
    try {
      roleArn = changes.role && (await resolveRole(changes.role));
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    }
    updateGateway.mutate(toUpdateGatewayInput(opened, changes, roleArn), {
      onSuccess: (updated) => {
        notify({ type: 'success', content: `Gateway ${updated.name} updated.` });
        navigate(toolsPaths.gateway(updated.id));
      },
      onError: (error) => {
        const isReloaded = reloadAfter(error, (stored) =>
          setValues((current) =>
            rebaseValues(gatewayFormValues(opened), current, gatewayFormValues(stored)),
          ),
        );
        if (!isReloaded) notify(updateFailure(error, `gateway ${gateway.name}`));
      },
    });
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
        <SpaceBetween size="l">
          <GatewayFormFields
            values={values}
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            errors={hasSubmitted ? errors : null}
            defaultRoleName={defaultRoleName}
            storedGateway={opened}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The inbound authorization">
              The form now holds your changes on top of the new authorization. Check them and save
              again.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditGatewayPage() {
  const { gatewayId = '' } = useParams();
  const query = useGateway(gatewayId);
  const { error, refetch } = query;
  const gateway = freshData(query);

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
  if (!gateway) return <LoadingState text="Loading gateway" />;
  return <EditGatewayForm gateway={gateway} />;
}
