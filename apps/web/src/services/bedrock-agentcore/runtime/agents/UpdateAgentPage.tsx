import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { resolveServiceRoleArn, suggestRoleName } from '../../components/service-role';
import { updateFailure } from '../../components/update-failure';
import { AgentNotFound } from '../components/AgentNotFound';
import { runtimePaths } from '../runtime-paths';
import { useAgentRuntime, useUpdateAgentRuntime } from '../runtime-queries';
import type { AgentRuntime } from '../runtime-types';
import {
  agentValuesFrom,
  type AgentFormValues,
  hasAgentFormErrors,
  ROLE_NAME_PREFIX,
  toUpdateInput,
  validateAgentForm,
} from './agent-form';
import { AgentRuntimeFormFields } from './AgentRuntimeFormFields';

/** Sends only what the user changed: a version can hold settings that this form does not have. */
function UpdateAgentForm({ runtime }: { runtime: AgentRuntime }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateRuntime = useUpdateAgentRuntime(runtime.id);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  // The query refreshes while the form is open; what the user changed is measured against this
  const [openedRuntime] = useState(runtime);
  const openedValues = agentValuesFrom(openedRuntime);
  const [values, setValues] = useState<AgentFormValues>(openedValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateAgentForm(values, openedValues);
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
    const input = toUpdateInput(openedValues, values, roleArn);
    if (!input) {
      navigate(runtimePaths.agent(runtime.id));
      return;
    }
    updateRuntime.mutate(input, {
      onSuccess: (updated) => {
        notify({
          type: 'success',
          content: `Agent ${updated.name} updated to version ${updated.version}.`,
        });
        navigate(runtimePaths.agent(updated.id));
      },
      onError: (error) => notify(updateFailure(error, `agent ${runtime.name}`)),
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
          storedRuntime={openedRuntime}
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}

/** Built without a capture: a new version with another image, role, protocol or variables. */
export function UpdateAgentPage() {
  const { agentRuntimeId = '' } = useParams();
  const query = useAgentRuntime(agentRuntimeId);
  const { error, refetch } = query;
  const runtime = freshData(query);

  if (isNotFound(error)) return <AgentNotFound id={agentRuntimeId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="agent" onRetry={() => void refetch()} />
    );
  }
  if (!runtime) return <LoadingState text="Loading agent" />;
  return <UpdateAgentForm runtime={runtime} />;
}
