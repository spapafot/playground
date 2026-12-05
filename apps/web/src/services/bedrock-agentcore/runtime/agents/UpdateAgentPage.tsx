import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { AgentNotFound } from '../components/AgentNotFound';
import { runtimePaths } from '../runtime-paths';
import { useAgentRuntime, useUpdateAgentRuntime } from '../runtime-queries';
import type { AgentRuntime } from '../runtime-types';
import {
  agentValuesFrom,
  type AgentFormValues,
  hasAgentFormErrors,
  ROLE_NAME_PREFIX,
  toConfigurationInput,
  validateAgentForm,
} from './agent-form';
import { AgentRuntimeFormFields } from './AgentRuntimeFormFields';

/** UpdateAgentRuntime clears what it is not sent, so the form starts from the latest version. */
function UpdateAgentForm({ runtime }: { runtime: AgentRuntime }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateRuntime = useUpdateAgentRuntime(runtime.id);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<AgentFormValues>(() => agentValuesFrom(runtime));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateAgentForm(values, false);
  const nextVersion = Number(runtime.version) + 1;

  function change(changes: Partial<AgentFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasAgentFormErrors(errors)) return;
    let roleArn: string;
    setIsCreatingRole(true);
    try {
      roleArn = await resolveServiceRoleArn(values.role);
      if (values.role.mode === 'new') change({ role: { mode: 'existing', roleArn } });
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    } finally {
      setIsCreatingRole(false);
    }
    updateRuntime.mutate(toConfigurationInput(values, roleArn), {
      onSuccess: (updated) => {
        notify({
          type: 'success',
          content: `Agent ${updated.name} updated to version ${updated.version}.`,
        });
        navigate(runtimePaths.agent(updated.id));
      },
      onError: (error) => reportError(error, `Failed to update agent ${runtime.name}`),
    });
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={`Saving creates version ${nextVersion}. The DEFAULT endpoint moves to the new version.`}
          >
            Update {runtime.name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Update agent"
            isSubmitting={isCreatingRole || updateRuntime.isPending}
            onCancel={() => navigate(runtimePaths.agent(runtime.id))}
          />
        }
      >
        <AgentRuntimeFormFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={change}
          includeName={false}
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}

/** Built without a capture: a new version with another image, role, protocol or variables. */
export function UpdateAgentPage() {
  const { agentRuntimeId = '' } = useParams();
  const { data: runtime, error, isPending, refetch } = useAgentRuntime(agentRuntimeId);

  if (isNotFound(error)) return <AgentNotFound id={agentRuntimeId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="agent" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !runtime) return <LoadingState text="Loading agent" />;
  return <UpdateAgentForm runtime={runtime} />;
}
