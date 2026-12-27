import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import { PendingModifications } from '../databases/details/PendingModifications';
import { rdsKeys, useDbInstance } from '../rds-queries';
import type { DbInstance } from '../rds-types';
import { ChangedDatabaseAlert } from './ChangedDatabaseAlert';
import { useModifyDbInstance } from './create-queries';
import { formFromInstance, hasErrors, modifyErrors } from './database-form';
import {
  BackupFields,
  DeletionProtectionField,
  MaintenanceFields,
  OptionGroupField,
  ParameterGroupField,
} from './fields/AdditionalFields';
import { EngineVersionField } from './fields/EngineFields';
import { DeploymentField } from './fields/InstanceFields';
import { LogExportsField } from './fields/MonitoringFields';
import {
  CredentialsFields,
  DatabaseAuthenticationField,
  IdentifierField,
} from './fields/SettingsFields';
import { useNewDefaultGroups } from './FittingGroups';
import { LoadedResource } from './LoadedResource';
import { diffInstance } from './modify-diff';
import { loadedInstance, useModifyForm, withPendingValues } from './modify-form';
import { ModifySummary } from './ModifySummary';
import {
  ConnectivityContainer,
  InstanceConfigurationContainer,
  MonitoringContainer,
  StorageContainer,
} from './sections/DatabaseSections';
import { useModifyStorageLimits } from './use-storage-limits';

function ModifyInstanceForm({ instance }: { instance: DbInstance }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const state = useModifyForm(rdsKeys.dbInstance(instance.id), instance, (database) =>
    formFromInstance(withPendingValues(database)),
  );
  const { form, errors, setErrors, opened, database } = state;
  const storage = useModifyStorageLimits(instance.id, form);
  const modify = useModifyDbInstance();
  const [step, setStep] = useState<'edit' | 'summary'>('edit');
  const [applyImmediately, setApplyImmediately] = useState(false);
  const title = `Modify DB instance: ${instance.id}`;
  const detailsPath = rdsPaths.instance(instance.id);
  const withGroups = useNewDefaultGroups(opened, form, state.version);
  const modifications = diffInstance(opened, withGroups.form, storage.limits);

  function next(event: FormEvent) {
    event.preventDefault();
    const validation = modifyErrors(opened, form, {
      kind: 'instance',
      credentials: 'modify',
      storage: true,
      storageLimits: storage.limits,
      instanceClass: true,
      serverlessCapacity: false,
      databaseName: false,
      port: true,
      windows: true,
      tags: false,
    });
    setErrors(validation);
    if (!hasErrors(validation)) setStep('summary');
  }

  function submit() {
    const id = modifications.request.newId ?? instance.id;
    modify.mutate(
      {
        id: instance.id,
        request: {
          ...modifications.request,
          applyImmediately,
          loaded: loadedInstance(withPendingValues(database)),
        },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: applyImmediately
              ? `Successfully modified DB instance ${id}.`
              : `Successfully modified DB instance ${id}. The changes wait for the next maintenance window.`,
          });
          navigate(rdsPaths.instance(id));
        },
        onError: (error) => {
          if (state.reloadAfter(error)) return;
          reportError(error, `Failed to modify DB instance ${instance.id}`);
        },
      },
    );
  }

  const changedAlert = state.hasChanged && (
    <ChangedDatabaseAlert noun="DB instance" hasLostPassword={state.hasLostPassword} />
  );

  if (step === 'summary') {
    return (
      <ModifySummary
        title={title}
        noun="DB instance"
        rows={modifications.rows}
        maintenanceWindow={database.preferredMaintenanceWindow}
        changedAlert={changedAlert}
        applyImmediately={applyImmediately}
        onApplyImmediatelyChange={setApplyImmediately}
        submitLabel="Modify DB instance"
        isSubmitting={modify.isPending || withGroups.isLoading}
        onBack={() => setStep('edit')}
        onCancel={() => navigate(detailsPath)}
        onSubmit={submit}
      />
    );
  }

  const props = { ...state, errors };
  const hasPending = Object.keys(database.pendingModifiedValues).length > 0;
  return (
    <form onSubmit={next} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" onClick={() => navigate(detailsPath)}>
              Cancel
            </Button>
            <Button variant="primary">Continue</Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          {changedAlert}
          {hasPending && (
            <Alert type="info" header="This DB instance has pending modifications">
              <SpaceBetween size="xs">
                <Box variant="span" color="inherit">
                  They wait for the maintenance window. The settings below show these values.
                </Box>
                <PendingModifications values={database.pendingModifiedValues} />
              </SpaceBetween>
            </Alert>
          )}
          <Container header={<Header variant="h2">Settings</Header>}>
            <SpaceBetween size="l">
              <EngineVersionField
                {...props}
                opened={opened}
                label="DB engine version"
                minimumVersion={database.engineVersion}
              />
              <IdentifierField {...props} kind="instance" />
              <CredentialsFields
                {...props}
                mode="modify"
                alreadyManaged={database.masterUserSecret !== null}
              />
              <DatabaseAuthenticationField {...props} />
            </SpaceBetween>
          </Container>
          <InstanceConfigurationContainer {...props} template={null} />
          <StorageContainer
            {...props}
            storage={storage}
            keepsAutoscaling={opened.storageAutoscaling && form.storageAutoscaling}
          />
          <Container header={<Header variant="h2">Availability & durability</Header>}>
            <DeploymentField {...props} variant="radio" />
          </Container>
          <ConnectivityContainer
            {...props}
            kind="instance"
            show={{ publicAccess: true, securityGroups: true, certificate: true, port: true }}
          />
          <MonitoringContainer {...props} showKmsKey={false} showLogExports={false} />
          <ExpandableSection
            variant="container"
            headerText="Additional configuration"
            defaultExpanded
          >
            <SpaceBetween size="l">
              <Header variant="h3">Database options</Header>
              <ParameterGroupField {...props} />
              <OptionGroupField {...props} />
              <Header variant="h3">Backup</Header>
              <BackupFields {...props} kind="instance" />
              <Header variant="h3">Log exports</Header>
              <LogExportsField {...props} />
              <Header variant="h3">Maintenance</Header>
              <MaintenanceFields {...props} />
              <DeletionProtectionField {...props} />
            </SpaceBetween>
          </ExpandableSection>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function ModifyInstancePage() {
  const id = useParams().id ?? '';
  const instance = useDbInstance(id);
  return (
    <LoadedResource
      query={instance}
      noun="DB instance"
      id={id}
      backHref={rdsPaths.databases}
      backText="Go to Databases"
    >
      {(data) => <ModifyInstanceForm instance={data} />}
    </LoadedResource>
  );
}
