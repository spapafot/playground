import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { runtimePaths } from '../runtime-paths';
import { useCreateAgentRuntime } from '../runtime-queries';
import {
  type AgentFormValues,
  hasErrors,
  initialAgentValues,
  suggestAgentName,
  suggestAgentRoleName,
  toConfigurationInput,
  validateAgentForm,
} from './agent-form';
import { AgentRuntimeFormFields } from './AgentRuntimeFormFields';

/** "Create runtime": an agent on AgentCore Runtime from code or from an image. */
export function DeployAgentPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRuntime = useCreateAgentRuntime();
  const [defaultRoleName] = useState(suggestAgentRoleName);
  const [values, setValues] = useState<AgentFormValues>(() =>
    initialAgentValues(suggestAgentName(), defaultRoleName),
  );
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAgentForm(values);

  function change(changes: Partial<AgentFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createRuntime.mutate(
      { name: values.name, ...toConfigurationInput(values) },
      {
        onSuccess: (runtime) => {
          notify({ type: 'success', content: `Agent ${runtime.name} created.` });
          navigate(runtimePaths.agent(runtime.id));
        },
        onError: (error) => reportError(error, 'Failed to create agent'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create runtime" />}
            description="This workflow provides a streamlined process for deploying externally-developed runtimes on Amazon Bedrock AgentCore with enterprise-grade security and scalability."
          >
            Create runtime
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create runtime"
            isSubmitting={createRuntime.isPending}
            onCancel={() => navigate(runtimePaths.agents)}
          />
        }
      >
        <SpaceBetween size="l">
          <AgentRuntimeFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            defaultRoleName={defaultRoleName}
          />
          <Alert type="info">
            Automatically generates a default endpoint linked to the agent&apos;s latest version for
            quick and convenient testing. Intended for development use only; avoid using this
            endpoint in production environments - create dedicated Endpoints for production
            deployment.
          </Alert>
        </SpaceBetween>
      </Form>
    </form>
  );
}
