import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type TagDraft, toTagMap, validateTags } from '../../../../utils/tags';
import { suggestRoleName } from '../../components/service-role';
import { TagsContainer } from '../../components/TagsContainer';
import { runtimePaths } from '../runtime-paths';
import { useCreateAgentRuntime } from '../runtime-queries';
import {
  type AgentFormValues,
  hasAgentFormErrors,
  initialAgentValues,
  ROLE_NAME_PREFIX,
  toConfigurationInput,
  validateAgentForm,
} from './agent-form';
import { AgentRuntimeFormFields } from './AgentRuntimeFormFields';

/** Built without a capture: an agent on AgentCore Runtime from an image or from code. */
export function DeployAgentPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRuntime = useCreateAgentRuntime();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<AgentFormValues>(() => initialAgentValues(defaultRoleName));
  // Errors stay hidden until the first submit, then follow every edit
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateAgentForm(values);

  function change(changes: Partial<AgentFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasAgentFormErrors(errors) || validateTags(tags).some(Boolean)) return;
    createRuntime.mutate(
      { name: values.name, ...toConfigurationInput(values), tags: toTagMap(tags) },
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
            description="Deploy an agent built with any framework on a serverless runtime."
          >
            Deploy your code
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Deploy agent"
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
          <TagsContainer tags={tags} onChange={setTags} hasSubmitted={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
