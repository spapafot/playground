import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { rdsPaths } from '../rds-paths';
import { rdsKeys, useDbCluster, useDbInstances } from '../rds-queries';
import type { DbCluster, DbInstance } from '../rds-types';
import { ChangedDatabaseAlert } from './ChangedDatabaseAlert';
import { useModifyDbCluster } from './create-queries';
import { formFromCluster, hasErrors, modifyErrors } from './database-form';
import {
  BackupFields,
  ClusterParameterGroupField,
  DeletionProtectionField,
  MaintenanceFields,
} from './fields/AdditionalFields';
import { EngineVersionField } from './fields/EngineFields';
import { CapacityFields } from './fields/InstanceFields';
import { LogExportsField } from './fields/MonitoringFields';
import {
  CredentialsFields,
  DatabaseAuthenticationField,
  IdentifierField,
} from './fields/SettingsFields';
import { ClusterStorageField } from './fields/StorageFields';
import { useNewDefaultGroups } from './FittingGroups';
import { LoadedResource } from './LoadedResource';
import { diffCluster } from './modify-diff';
import { loadedCluster, useModifyForm } from './modify-form';
import { ModifySummary } from './ModifySummary';
import { ConnectivityContainer, MonitoringContainer } from './sections/DatabaseSections';

interface ModifyClusterFormProps {
  cluster: DbCluster;
  writer: DbInstance | undefined;
}

function ModifyClusterForm({ cluster, writer }: ModifyClusterFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const state = useModifyForm(rdsKeys.dbCluster(cluster.id), cluster, (database) =>
    formFromCluster(database, writer),
  );
  const { form, errors, setErrors, opened, database } = state;
  const modify = useModifyDbCluster();
  const [step, setStep] = useState<'edit' | 'summary'>('edit');
  const [applyImmediately, setApplyImmediately] = useState(false);
  const title = `Modify DB cluster: ${cluster.id}`;
  const detailsPath = rdsPaths.cluster(cluster.id);
  const withGroups = useNewDefaultGroups(opened, form, state.version);
  const modifications = diffCluster(opened, withGroups.form);
  const serverless = form.scalability === 'serverless';

  function next(event: FormEvent) {
    event.preventDefault();
    const validation = modifyErrors(opened, form, {
      kind: 'cluster',
      credentials: 'modify',
      storage: false,
      storageLimits: null,
      instanceClass: false,
      serverlessCapacity: serverless,
      databaseName: false,
      port: true,
      windows: true,
      tags: false,
    });
    setErrors(validation);
    if (!hasErrors(validation)) setStep('summary');
  }

  function submit() {
    const id = modifications.request.newId ?? cluster.id;
    modify.mutate(
      {
        id: cluster.id,
        request: { ...modifications.request, applyImmediately, loaded: loadedCluster(database) },
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully modified DB cluster ${id}.` });
          navigate(rdsPaths.cluster(id));
        },
        onError: (error) => {
          if (state.reloadAfter(error)) return;
          reportError(error, `Failed to modify DB cluster ${cluster.id}`);
        },
      },
    );
  }

  const changedAlert = state.hasChanged && (
    <ChangedDatabaseAlert noun="DB cluster" hasLostPassword={state.hasLostPassword} />
  );

  if (step === 'summary') {
    return (
      <ModifySummary
        title={title}
        noun="DB cluster"
        rows={modifications.rows}
        maintenanceWindow={database.preferredMaintenanceWindow}
        changedAlert={changedAlert}
        applyImmediately={applyImmediately}
        onApplyImmediatelyChange={setApplyImmediately}
        submitLabel="Modify cluster"
        isSubmitting={modify.isPending || withGroups.isLoading}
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
          {changedAlert}
          <Container header={<Header variant="h2">Settings</Header>}>
            <SpaceBetween size="l">
              <EngineVersionField
                {...props}
                opened={opened}
                label="DB engine version"
                minimumVersion={database.engineVersion}
              />
              <IdentifierField {...props} kind="cluster" />
              <CredentialsFields
                {...props}
                mode="modify"
                alreadyManaged={database.masterUserSecret !== null}
              />
              <DatabaseAuthenticationField {...props} />
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Cluster storage configuration" />}>
                Cluster storage configuration
              </Header>
            }
          >
            <ClusterStorageField {...props} />
          </Container>
          {serverless && (
            <Container header={<Header variant="h2">Capacity settings</Header>}>
              <CapacityFields {...props} />
            </Container>
          )}
          <ConnectivityContainer
            {...props}
            kind="cluster"
            show={{ securityGroups: true, dataApi: true, port: true }}
          />
          <MonitoringContainer {...props} showKmsKey={false} showLogExports={false} />
          <ExpandableSection
            variant="container"
            headerText="Additional configuration"
            defaultExpanded
          >
            <SpaceBetween size="l">
              <Header variant="h3">Database options</Header>
              <ClusterParameterGroupField {...props} />
              <Header variant="h3">Backup</Header>
              <BackupFields {...props} kind="cluster" showEnable={false} />
              <Header variant="h3">Log exports</Header>
              <LogExportsField {...props} />
              <Header variant="h3">Maintenance</Header>
              <MaintenanceFields {...props} showAutoMinorVersionUpgrade={false} />
              <DeletionProtectionField {...props} />
            </SpaceBetween>
          </ExpandableSection>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Waits for the instance list too: the writer's class says whether the cluster is serverless. */
function ClusterWithWriter({ cluster }: { cluster: DbCluster }) {
  const query = useDbInstances();
  const instances = freshData(query);
  if (!instances && !query.isError) return null;
  const writerId = cluster.members.find((member) => member.isWriter)?.instanceId;
  const writer = instances?.find((instance) => instance.id === writerId);
  return <ModifyClusterForm cluster={cluster} writer={writer} />;
}

export function ModifyClusterPage() {
  const id = useParams().id ?? '';
  const cluster = useDbCluster(id);
  return (
    <LoadedResource
      query={cluster}
      noun="DB cluster"
      id={id}
      backHref={rdsPaths.databases}
      backText="Go to Databases"
    >
      {(data) => <ClusterWithWriter cluster={data} />}
    </LoadedResource>
  );
}
