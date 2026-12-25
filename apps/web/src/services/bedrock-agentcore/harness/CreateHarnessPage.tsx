import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { agentCorePaths } from '../agentcore-paths';
import { suggestRoleName } from '../components/service-role';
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
  const errors = validateHarness(values);

  function change(changes: Partial<HarnessFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    createHarness.mutate(toCreateInput(values), {
      onSuccess: (harness) => {
        notify({ type: 'success', content: `Harness ${harness.name} created.` });
        navigate(harnessPaths.harness(harness.id));
      },
      onError: (error) => reportError(error, 'Failed to create harness'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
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
            isSubmitting={createHarness.isPending}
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
