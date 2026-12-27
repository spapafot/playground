import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { suggestRoleName } from '../components/service-role';
import { storedValues } from '../components/stored-values';
import { useReportUpdateFailure } from '../components/update-failure';
import {
  configurationChanges,
  configurationFormValues,
  describeConfiguration,
  hasConfigurationErrors,
  reapplyConfigurationEdits,
  ROLE_NAME_PREFIX,
  validateConfigurationChanges,
} from './configuration-form';
import { ConfigurationFormFields } from './ConfigurationFormFields';
import { ConfigurationNotFound } from './ConfigurationNotFound';
import { evaluationPaths } from './evaluations-paths';
import {
  evaluationKeys,
  useEvaluationConfiguration,
  useUpdateEvaluationConfiguration,
} from './evaluations-queries';
import type { EvaluationConfiguration } from './evaluations-types';

/** Sends only what the user changed: a configuration can hold settings that this form lacks. */
function EditConfigurationForm({ configuration }: { configuration: EvaluationConfiguration }) {
  const { id, name } = configuration;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportFailure = useReportUpdateFailure(`evaluation configuration ${name}`);
  const updateConfiguration = useUpdateEvaluationConfiguration();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const {
    state: opened,
    opened: openedValues,
    firstOpened,
    values,
    change,
    hasChanged,
    replaced,
    reloadAfter,
  } = useEditForm(evaluationKeys.configuration(id), configuration, configurationFormValues, {
    reapply: reapplyConfigurationEdits,
    describe: describeConfiguration,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateConfigurationChanges(values, storedValues(firstOpened, openedValues));
  const detailsPath = evaluationPaths.configuration(id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasConfigurationErrors(errors)) return;
    const changes = configurationChanges(opened, values);
    if (!changes) {
      navigate(detailsPath);
      return;
    }
    updateConfiguration.mutate(
      { id, input: changes },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Evaluation configuration ${name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => reportFailure(error, reloadAfter(error)),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit {name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateConfiguration.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <ConfigurationFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            defaultRoleName={defaultRoleName}
            stored={opened}
          />
          {hasChanged && (
            <ChangedFieldsAlert setting="The evaluation configuration" replaced={replaced} />
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditConfigurationPage() {
  const { configurationId = '' } = useParams();
  const query = useEvaluationConfiguration(configurationId);
  const { error, refetch } = query;
  const configuration = freshData(query);

  if (isNotFound(error)) return <ConfigurationNotFound id={configurationId} />;
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="evaluation configuration"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!configuration) return <LoadingState text="Loading evaluation configuration" />;
  return <EditConfigurationForm configuration={configuration} />;
}
