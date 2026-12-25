import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { resolveServiceRoleArn, suggestRoleName } from '../components/service-role';
import {
  type ConfigurationFormValues,
  hasConfigurationErrors,
  newConfigurationValues,
  ROLE_NAME_PREFIX,
  toCreateConfigurationInput,
  validateConfigurationForm,
} from './configuration-form';
import { ConfigurationFormFields } from './ConfigurationFormFields';
import { evaluationPaths } from './evaluations-paths';
import { useCreateEvaluationConfiguration } from './evaluations-queries';
import { CONFIGURATION_LIMITATION } from './limitations';

/** Built without a capture. */
export function CreateConfigurationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createConfiguration = useCreateEvaluationConfiguration();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const [values, setValues] = useState<ConfigurationFormValues>(() =>
    newConfigurationValues(defaultRoleName),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateConfigurationForm(values);

  function change(changes: Partial<ConfigurationFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasConfigurationErrors(errors)) return;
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
    createConfiguration.mutate(toCreateConfigurationInput(values, roleArn), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Evaluation configuration ${name} created.` });
        navigate(evaluationPaths.configuration(id));
      },
      onError: (error) => reportError(error, 'Failed to create evaluation configuration'),
    });
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={
          <Header variant="h1" description={CONFIGURATION_LIMITATION}>
            Create evaluation configuration
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create evaluation configuration"
            isSubmitting={isCreatingRole || createConfiguration.isPending}
            onCancel={() => navigate(evaluationPaths.tab('evaluation-configurations'))}
          />
        }
      >
        <ConfigurationFormFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={change}
          defaultRoleName={defaultRoleName}
        />
      </Form>
    </form>
  );
}
