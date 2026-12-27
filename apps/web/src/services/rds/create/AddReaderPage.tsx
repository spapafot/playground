import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useDbCluster, useDbInstances } from '../rds-queries';
import type { DbCluster } from '../rds-types';
import { useCreateDbInstance } from './create-queries';
import { type DatabaseForm, hasErrors, validateDatabaseForm } from './database-form';
import {
  FailoverPriorityField,
  MaintenanceFields,
  ParameterGroupField,
} from './fields/AdditionalFields';
import { InstanceClassField } from './fields/InstanceFields';
import { IdentifierField } from './fields/SettingsFields';
import { FittingGroups } from './FittingGroups';
import { LoadedResource } from './LoadedResource';
import { formFromSourceCluster, toAddReaderRequest } from './restore-requests';
import { ConnectivityContainer, MonitoringContainer } from './sections/DatabaseSections';
import { useDatabaseForm } from './use-database-form';

interface AddReaderFormProps {
  cluster: DbCluster;
  initial: DatabaseForm;
}

function AddReaderForm({ cluster, initial }: AddReaderFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const state = useDatabaseForm(() => ({
    ...initial,
    // The console proposes the next instance number of the cluster
    identifier: `${cluster.id}-instance-${cluster.members.length + 1}`,
    failoverPriority: '',
    availabilityZone: null,
  }));
  const { form, errors, setErrors } = state;
  const addReader = useCreateDbInstance();
  const serverless = form.scalability === 'serverless';
  const detailsPath = rdsPaths.cluster(cluster.id);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (addReader.isPending) return;
    const validation = validateDatabaseForm(form, {
      kind: 'instance',
      credentials: 'none',
      storage: false,
      storageLimits: null,
      instanceClass: !serverless,
      serverlessCapacity: false,
      databaseName: false,
      port: false,
      windows: false,
      tags: false,
    });
    setErrors(validation);
    if (hasErrors(validation)) return;
    addReader.mutate(toAddReaderRequest(form, cluster), {
      onSuccess: (instance) => {
        notify({ type: 'success', content: `Adding reader ${instance.id} to ${cluster.id}.` });
        navigate(detailsPath);
      },
      onError: (error) => reportError(error, `Failed to add a reader to ${cluster.id}`),
    });
  }

  const props = { ...state, errors };
  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add reader</Header>}
        actions={
          <FormActions
            submitLabel="Add reader"
            isSubmitting={addReader.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Settings</Header>}>
            <SpaceBetween size="l">
              <KeyValuePairs
                columns={3}
                items={[
                  { label: 'DB cluster identifier', value: cluster.id },
                  { label: 'DB engine', value: formatEngine(cluster.engine) },
                  { label: 'DB engine version', value: cluster.engineVersion },
                ]}
              />
              <IdentifierField {...props} kind="instance" />
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Instance configuration</Header>}>
            {serverless ? (
              <FormField label="DB instance class">
                <Box>Serverless v2 (db.serverless)</Box>
              </FormField>
            ) : (
              <InstanceClassField {...props} template={null} />
            )}
          </Container>
          <ConnectivityContainer
            {...props}
            kind="instance"
            show={{ availabilityZone: true, publicAccess: true }}
          />
          <MonitoringContainer {...props} showKmsKey={false} showLogExports={false} />
          <ExpandableSection
            variant="container"
            headerText="Additional configuration"
            defaultExpanded
          >
            <SpaceBetween size="l">
              <FailoverPriorityField {...props} />
              <ParameterGroupField {...props} />
              <MaintenanceFields {...props} showWindow={false} />
            </SpaceBetween>
          </ExpandableSection>
        </SpaceBetween>
      </Form>
    </form>
  );
}

function ClusterWithWriter({ cluster }: { cluster: DbCluster }) {
  const instances = useDbInstances();
  if (instances.isPending) return null;
  const writerId = cluster.members.find((member) => member.isWriter)?.instanceId;
  const writer = instances.data?.find((instance) => instance.id === writerId);
  return (
    <FittingGroups initial={formFromSourceCluster(cluster, writer)}>
      {(initial) => <AddReaderForm cluster={cluster} initial={initial} />}
    </FittingGroups>
  );
}

export function AddReaderPage() {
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
