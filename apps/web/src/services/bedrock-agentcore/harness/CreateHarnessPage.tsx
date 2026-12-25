import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { agentCorePaths } from '../agentcore-paths';
import { resolveServiceRoleArn, suggestRoleName } from '../components/service-role';
import {
  type HarnessFormValues,
  newHarnessValues,
  ROLE_NAME_PREFIX,
  toCreateInput,
  validateHarness,
} from './harness-form';
import { harnessPaths } from './harness-paths';
import { useCreateHarness } from './harness-queries';
import { HarnessFormFields } from './HarnessFormFields';

/** Built without a capture. */
export function CreateHarnessPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createHarness = useCreateHarness();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<HarnessFormValues>(() => newHarnessValues(defaultRoleName));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateHarness(values);

  function change(changes: Partial<HarnessFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    let roleArn: string;
    setIsCreatingRole(true);
    try {
      roleArn = await resolveServiceRoleArn(values.role);
      // A retry after a failed create reuses the role instead of creating it again
      if (values.role.mode === 'new') change({ role: { mode: 'existing', roleArn } });
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    } finally {
      setIsCreatingRole(false);
    }
    createHarness.mutate(toCreateInput(values, roleArn), {
      onSuccess: (harness) => {
        notify({ type: 'success', content: `Harness ${harness.name} created.` });
        navigate(harnessPaths.harness(harness.id));
      },
      onError: (error) => reportError(error, 'Failed to create harness'),
    });
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Pick a model, write a prompt, and add tools. The harness runs the agent loop."
          >
            Create harness
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create harness"
            isSubmitting={isCreatingRole || createHarness.isPending}
            onCancel={() => navigate(agentCorePaths.agents)}
          />
        }
      >
        <HarnessFormFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={change}
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}
