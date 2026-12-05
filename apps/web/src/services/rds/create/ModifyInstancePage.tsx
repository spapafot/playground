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
import { useDbInstance } from '../rds-queries';
import type { DbInstance } from '../rds-types';
import { useModifyDbInstance } from './create-queries';
import { formFromInstance, hasErrors, validateDatabaseForm } from './database-form';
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
import { LoadedResource } from './LoadedResource';
import { diffInstance } from './modify-diff';
import { ModifySummary } from './ModifySummary';
import {
  ConnectivityContainer,
  InstanceConfigurationContainer,
  MonitoringContainer,
  StorageContainer,
} from './sections/DatabaseSections';
import { useDatabaseForm } from './use-database-form';
import { useModifyStorageLimits } from './use-storage-limits';

function ModifyInstanceForm({ instance }: { instance: DbInstance }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [initial] = useState(() => formFromInstance(instance));
  const state = useDatabaseForm(() => initial);
  const { form, errors, setErrors } = state;
  const storage = useModifyStorageLimits(instance.id, form);
  const modify = useModifyDbInstance();
  const [step, setStep] = useState<'edit' | 'summary'>('edit');
  const [applyImmediately, setApplyImmediately] = useState(false);
  const title = `Modify DB instance: ${instance.id}`;
  const detailsPath = rdsPaths.instance(instance.id);
  const modifications = diffInstance(initial, form, storage.limits);

  function next(event: FormEvent) {
    event.preventDefault();
    const validation = validateDatabaseForm(form, {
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
      { id: instance.id, request: { ...modifications.request, applyImmediately } },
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
        onError: (error) => reportError(error, `Failed to modify DB instance ${instance.id}`),
      },
    );
  }

  if (step === 'summary') {
    return (
      <ModifySummary
        title={title}
        noun="DB instance"
        rows={modifications.rows}
        maintenanceWindow={instance.preferredMaintenanceWindow}
        applyImmediately={applyImmediately}
        onApplyImmediatelyChange={setApplyImmediately}
        submitLabel="Modify DB instance"
        isSubmitting={modify.isPending}
        onBack={() => setStep('edit')}
        onCancel={() => navigate(detailsPath)}
        onSubmit={submit}
      />
    );
  }

  const props = { ...state, errors };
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
          <Container header={<Header variant="h2">Settings</Header>}>
            <SpaceBetween size="l">
              <EngineVersionField
                {...props}
                label="DB engine version"
                minimumVersion={instance.engineVersion}
              />
              <IdentifierField {...props} kind="instance" />
              <CredentialsFields
                {...props}
                mode="modify"
                alreadyManaged={instance.masterUserSecret !== null}
              />
              <DatabaseAuthenticationField {...props} />
            </SpaceBetween>
          </Container>
          <InstanceConfigurationContainer {...props} template={null} />
          <StorageContainer {...props} storage={storage} />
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
