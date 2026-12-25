import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { type ApiError, isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  resolveServiceRoleArn,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../components/service-role';
import { updateFailure } from '../components/update-failure';
import {
  configurationChanges,
  type ConfigurationFormValues,
  configurationFormValues,
  hasConfigurationErrors,
  rebaseConfigurationValues,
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
  const reportError = useReportError();
  const updateConfiguration = useUpdateEvaluationConfiguration();
  const [defaultRoleName] = useState(() => suggestRoleName(ROLE_NAME_PREFIX));
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(evaluationKeys.configuration(id), configuration);
  const [values, setValues] = useState<ConfigurationFormValues>(() =>
    configurationFormValues(configuration),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const errors = validateConfigurationChanges(opened, values);
  const detailsPath = evaluationPaths.configuration(id);

  function change(changes: Partial<ConfigurationFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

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
    if (hasConfigurationErrors(errors)) return;
    const changes = configurationChanges(opened, values);
    if (!changes) {
      navigate(detailsPath);
      return;
    }
    const { role, ...input } = changes;
    let roleArn: string | undefined;
    try {
      roleArn = role && (await resolveRole(role));
    } catch (error) {
      reportError(error as ApiError, 'Failed to create the service role');
      return;
    }
    updateConfiguration.mutate(
      { id, input: { ...input, ...(roleArn ? { roleArn } : {}) } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Evaluation configuration ${name} updated.` });
          navigate(detailsPath);
        },
        onError: (error) => {
          const isReloaded = reloadAfter(error, (stored) =>
            setValues((current) => rebaseConfigurationValues(opened, current, stored)),
          );
          if (!isReloaded) notify(updateFailure(error, `evaluation configuration ${name}`));
        },
      },
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Form
        header={<Header variant="h1">Edit {name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={isCreatingRole || updateConfiguration.isPending}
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
            <ChangedElsewhereAlert setting="The evaluation configuration">
              The form now holds your changes on top of the current settings. Check them and save
              again.
            </ChangedElsewhereAlert>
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
