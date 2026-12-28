import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { agentCorePaths } from '../agentcore-paths';
import { suggestName } from '../components/suggested-names';
import {
  HARNESS_NAME_PREFIX,
  type HarnessFormValues,
  newHarnessValues,
  ROLE_NAME_PREFIX,
  toCreateInput,
  validateHarness,
} from './harness-form';
import { harnessPaths } from './harness-paths';
import { useCreateHarness } from './harness-queries';
import { HarnessFormFields } from './HarnessFormFields';

/** "Create Harness": a harness from a model, a prompt and tools. */
export function CreateHarnessPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createHarness = useCreateHarness();
  const [defaultRoleName] = useState(() => suggestName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<HarnessFormValues>(() =>
    newHarnessValues(suggestName(HARNESS_NAME_PREFIX), defaultRoleName),
  );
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
        notify({
          type: 'success',
          content: `${harness.name}, Version ${harness.version ?? 1} was successfully created.`,
        });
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
            description="Configure your Harness's model, tools, and runtime environment. Settings defined here apply to all invocations by default and can be overridden at invocation time."
          >
            Create Harness
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create Harness"
            isSubmitting={createHarness.isPending}
            onCancel={() => navigate(agentCorePaths.agents)}
          />
        }
      >
        <SpaceBetween size="l">
          <Alert type="info">
            Default settings may change as Harness improves. To keep a setting fixed, configure it
            explicitly.
          </Alert>
          <HarnessFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            defaultRoleName={defaultRoleName}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
