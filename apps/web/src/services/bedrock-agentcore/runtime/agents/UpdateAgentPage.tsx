import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { FormActions } from '../../../../components/FormActions';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ChangedAlert } from '../../components/ChangedAlert';
import {
  resolveServiceRoleArn,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../components/service-role';
import { updateFailure } from '../../components/update-failure';
import { useRebasedForm } from '../../components/use-rebased-form';
import { AgentNotFound } from '../components/AgentNotFound';
import { runtimePaths } from '../runtime-paths';
import { runtimeKeys, useAgentRuntime, useUpdateAgentRuntime } from '../runtime-queries';
import type { AgentRuntime } from '../runtime-types';
import {
  agentChanges,
  agentValuesFrom,
  hasAgentFormErrors,
  rebaseAgentValues,
  ROLE_NAME_PREFIX,
  toUpdateInput,
  validateAgentChanges,
} from './agent-form';
import { AgentRuntimeFormFields } from './AgentRuntimeFormFields';

/** Sends only what the user changed: a version can hold settings that this form does not have. */
function UpdateAgentForm({ runtime }: { runtime: AgentRuntime }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateRuntime = useUpdateAgentRuntime(runtime.id);
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const { opened, values, change, replaced, reloadAfter } = useRebasedForm({
    queryKey: runtimeKeys.version(runtime.id, undefined),
    openedWith: runtime,
    toValues: agentValuesFrom,
    rebase: rebaseAgentValues,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateAgentChanges(opened, values);
  const nextVersion = Number(runtime.version) + 1;

  /** The ARN of a role that the user changed. */
  async function resolveRole(role: ServiceRoleChoice): Promise<string> {
    setIsCreatingRole(true);
    try {
      const roleArn = await resolveServiceRoleArn(role);
      // A retry after a failed save reuses the role instead of creating it again
      if (role.mode === 'new') change({ role: { mode: 'existing', roleArn } });
      return roleArn;
    } finally {
      setIsCreatingRole(false);
    }
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasAgentFormErrors(errors)) return;
    const changes = agentChanges(opened, values);
    if (Object.keys(changes).length === 0) {
      navigate(runtimePaths.agent(runtime.id));
      return;
    }
    let roleArn: string | undefined;
    try {
      roleArn = changes.role && (await resolveRole(changes.role));
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    }
    updateRuntime.mutate(toUpdateInput(opened, changes, roleArn), {
      onSuccess: (updated) => {
        notify({
          type: 'success',
          content: `Agent ${updated.name} updated to version ${updated.version}.`,
        });
        navigate(runtimePaths.agent(updated.id));
      },
      onError: (error) => {
        if (!reloadAfter(error)) notify(updateFailure(error, `agent ${runtime.name}`));
      },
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
        <SpaceBetween size="l">
          <AgentRuntimeFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            storedRuntime={opened}
            defaultRoleName={defaultRoleName}
          />
          <ChangedAlert setting="The agent" replaced={replaced} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: a new version of an agent with other settings. */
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
