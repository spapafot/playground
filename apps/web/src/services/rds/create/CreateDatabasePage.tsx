import Alert from '@cloudscape-design/components/alert';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isAuroraEngine } from '../rds-format';
import { type DatabaseKind, rdsPaths } from '../rds-paths';
import { ConnectionDetailsAction, CreateFlashHeader } from './ConnectionDetails';
import { useCreateDbCluster, useCreateDbInstance } from './create-queries';
import { generatePassword } from './create-rules';
import {
  type DatabaseForm,
  easyCreateForm,
  hasErrors,
  initialCreateForm,
  toCreateClusterRequest,
  toCreateInstanceRequest,
  validateDatabaseForm,
  type ValidationScope,
} from './database-form';
import { EasyCreateSections } from './EasyCreateSections';
import { CreationMethodSection, EngineOptionsSection } from './fields/EngineFields';
import { FullConfigurationSections } from './FullConfigurationSections';
import { resourceKindOf } from './sections/DatabaseSections';
import { useDatabaseForm } from './use-database-form';
import { type StorageChoices, useCreateStorageLimits } from './use-storage-limits';

function validationScope(form: DatabaseForm, storage: StorageChoices): ValidationScope {
  const aurora = isAuroraEngine(form.engine);
  const full = form.creationMethod === 'full';
  return {
    kind: resourceKindOf(form.engine),
    credentials: 'create',
    // Easy create sets the storage itself
    storage: full && !aurora,
    storageLimits: storage.limits,
    instanceClass: full && !(aurora && form.scalability === 'serverless'),
    serverlessCapacity: full && aurora && form.scalability === 'serverless',
    databaseName: full,
    port: full,
    windows: full,
    tags: full,
  };
}

/** The password the flash shows once: typed, generated here, or none with Secrets Manager. */
function chosenPassword(form: DatabaseForm): string | null {
  if (form.credentials === 'secrets-manager') return null;
  return form.autoGeneratePassword ? generatePassword() : form.password;
}

export function CreateDatabasePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const state = useDatabaseForm(() => initialCreateForm());
  const { form, errors, setErrors, version } = state;
  // Easy create sends its own defaults; the storage limits follow the size it picks
  const effective = form.creationMethod === 'easy' ? easyCreateForm(form) : form;
  const storage = useCreateStorageLimits(effective);
  const createInstance = useCreateDbInstance();
  const createCluster = useCreateDbCluster();
  const isSubmitting = createInstance.isPending || createCluster.isPending;

  function announce(kind: DatabaseKind, id: string, password: string | null) {
    notify({
      id: `rds-create-${kind}-${id}`,
      type: 'info',
      header: <CreateFlashHeader kind={kind} id={id} />,
      content: 'Your database might take a few minutes to launch.',
      action: (
        <ConnectionDetailsAction
          database={{ kind, id, masterUsername: effective.masterUsername, password }}
        />
      ),
    });
    navigate(rdsPaths.databases);
  }

  function onFailure(error: ApiError) {
    reportError(error, `Failed to create database ${effective.identifier.trim().toLowerCase()}`);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;
    const validation = validateDatabaseForm(effective, validationScope(effective, storage));
    setErrors(validation);
    if (hasErrors(validation)) return;
    const password = chosenPassword(effective);
    if (isAuroraEngine(effective.engine)) {
      createCluster.mutate(toCreateClusterRequest(effective, version, password ?? undefined), {
        onSuccess: ({ cluster }) => announce('cluster', cluster.id, password),
        onError: onFailure,
      });
      return;
    }
    createInstance.mutate(
      toCreateInstanceRequest(effective, version, storage.limits, password ?? undefined),
      {
        onSuccess: (instance) => announce('instance', instance.id, password),
        onError: onFailure,
      },
    );
  }

  const fieldProps = { ...state, errors };
  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Create database" />}>
            Create database
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create database"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(rdsPaths.databases)}
          />
        }
      >
        <SpaceBetween size="l">
          <EngineOptionsSection {...fieldProps} />
          <CreationMethodSection {...fieldProps} />
          {form.creationMethod === 'full' ? (
            <FullConfigurationSections {...fieldProps} storage={storage} />
          ) : (
            <EasyCreateSections {...fieldProps} />
          )}
          <Alert type="info">
            You are responsible for ensuring that you have all of the necessary rights for any
            third-party products or services that you use with AWS services.
          </Alert>
        </SpaceBetween>
      </Form>
    </form>
  );
}
