import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { suggestRoleName } from '../components/service-role';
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
  const errors = validateConfigurationForm(values);

  function change(changes: Partial<ConfigurationFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasConfigurationErrors(errors)) return;
    createConfiguration.mutate(toCreateConfigurationInput(values), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Evaluation configuration ${name} created.` });
        navigate(evaluationPaths.configuration(id));
      },
      onError: (error) => reportError(error, 'Failed to create evaluation configuration'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={CONFIGURATION_LIMITATION}>
            Create evaluation configuration
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create evaluation configuration"
            isSubmitting={createConfiguration.isPending}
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
