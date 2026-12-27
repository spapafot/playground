import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import type { EngineVersion } from '../rds-types';
import { type DatabaseForm, hasErrors, validateDatabaseForm } from './database-form';
import {
  BackupFields,
  ClusterParameterGroupField,
  DeletionProtectionField,
  MaintenanceFields,
  ParameterGroupField,
} from './fields/AdditionalFields';
import { EngineVersionField } from './fields/EngineFields';
import { CapacityFields, InstanceClassField, ScalabilityField } from './fields/InstanceFields';
import { LogExportsField } from './fields/MonitoringFields';
import {
  initialRestoreTime,
  RestoreTimeField,
  type RestoreWindow,
  toRestoreTime,
  validateRestoreTime,
} from './fields/RestoreTimeField';
import { DatabaseAuthenticationField, IdentifierField } from './fields/SettingsFields';
import { ClusterStorageField } from './fields/StorageFields';
import { ConnectivityContainer, TagsContainer } from './sections/DatabaseSections';
import { useDatabaseForm } from './use-database-form';

export interface NewClusterSubmission {
  form: DatabaseForm;
  version: EngineVersion | undefined;
  restoreTime: string | undefined;
}

interface NewClusterFormProps {
  title: string;
  submitLabel: string;
  initial: DatabaseForm;
  source: { label: string; value: string }[];
  restore?: { window: RestoreWindow | null; latestRestorableTime: string | null };
  /** What only a migration to Aurora can choose; a restore keeps the version and the key. */
  migration?: { versions: readonly string[]; versionDescription: string; encryption: ReactNode };
  cancelHref: string;
  isSubmitting: boolean;
  onSubmit: (submission: NewClusterSubmission) => void;
}

/** The form of Restore to point in time, Restore snapshot and Migrate snapshot to Aurora. */
export function NewClusterForm({
  title,
  submitLabel,
  initial,
  source,
  restore,
  migration,
  cancelHref,
  isSubmitting,
  onSubmit,
}: NewClusterFormProps) {
  const navigate = useNavigate();
  const state = useDatabaseForm(() => initial);
  const { form, errors, setErrors, version } = state;
  const [restoreTime, setRestoreTime] = useState(() =>
    initialRestoreTime(restore?.latestRestorableTime ?? null),
  );
  const [restoreTimeError, setRestoreTimeError] = useState<string | null>(null);
  const serverless = form.scalability === 'serverless';

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;
    const validation = validateDatabaseForm(form, {
      kind: 'cluster',
      credentials: 'none',
      storage: false,
      storageLimits: null,
      instanceClass: !serverless,
      serverlessCapacity: serverless,
      databaseName: false,
      port: true,
      windows: true,
      tags: true,
    });
    const timeError = restore ? validateRestoreTime(restoreTime, restore.window) : null;
    setErrors(validation);
    setRestoreTimeError(timeError);
    if (hasErrors(validation) || timeError) return;
    onSubmit({ form, version, restoreTime: restore ? toRestoreTime(restoreTime) : undefined });
  }

  const props = { ...state, errors };
  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions
            submitLabel={submitLabel}
            isSubmitting={isSubmitting}
            onCancel={() => navigate(cancelHref)}
          />
        }
      >
        <SpaceBetween size="l">
          {restore && (
            <Container header={<Header variant="h2">Restore time</Header>}>
              <RestoreTimeField
                kind="cluster"
                value={restoreTime}
                onChange={setRestoreTime}
                window={restore.window}
                latestRestorableTime={restore.latestRestorableTime}
                errorText={restoreTimeError ?? undefined}
              />
            </Container>
          )}
          <Container header={<Header variant="h2">Settings</Header>}>
            <SpaceBetween size="l">
              <KeyValuePairs columns={3} items={source} />
              {migration && (
                <EngineVersionField
                  {...props}
                  label="DB engine version"
                  offered={migration.versions}
                  description={migration.versionDescription}
                />
              )}
              <IdentifierField {...props} kind="cluster" />
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Cluster scalability type" />}>
                Instance configuration
              </Header>
            }
          >
            <SpaceBetween size="l">
              <ScalabilityField {...props} />
              {serverless ? (
                <CapacityFields {...props} />
              ) : form.engineVersion ? (
                <InstanceClassField {...props} template={null} />
              ) : null}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Cluster storage configuration</Header>}>
            <ClusterStorageField {...props} />
          </Container>
          <ConnectivityContainer
            {...props}
            kind="cluster"
            show={{
              subnetGroup: true,
              publicAccess: true,
              securityGroups: true,
              availabilityZone: migration !== undefined,
              port: true,
            }}
          />
          {migration?.encryption}
          <Container header={<Header variant="h2">Database authentication</Header>}>
            <DatabaseAuthenticationField {...props} />
          </Container>
          <ExpandableSection
            variant="container"
            headerText="Additional configuration"
            defaultExpanded
          >
            <SpaceBetween size="l">
              <ClusterParameterGroupField {...props} />
              <ParameterGroupField {...props} />
              <Header variant="h3">Backup</Header>
              <BackupFields {...props} kind="cluster" showEnable={false} />
              <LogExportsField {...props} />
              {migration && <MaintenanceFields {...props} showWindow={false} />}
              <DeletionProtectionField {...props} />
            </SpaceBetween>
          </ExpandableSection>
          <TagsContainer {...props} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
