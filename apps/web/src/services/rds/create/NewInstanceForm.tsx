import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import type { EngineVersion } from '../rds-types';
import {
  type DatabaseForm,
  hasErrors,
  type StorageLimits,
  validateDatabaseForm,
} from './database-form';
import {
  BackupFields,
  DeletionProtectionField,
  MaintenanceFields,
  OptionGroupField,
  ParameterGroupField,
} from './fields/AdditionalFields';
import { DeploymentField } from './fields/InstanceFields';
import { LogExportsField } from './fields/MonitoringFields';
import {
  initialRestoreTime,
  RestoreTimeField,
  type RestoreWindow,
  toRestoreTime,
  validateRestoreTime,
} from './fields/RestoreTimeField';
import { DatabaseAuthenticationField, IdentifierField } from './fields/SettingsFields';
import {
  ConnectivityContainer,
  InstanceConfigurationContainer,
  MonitoringContainer,
  StorageContainer,
  TagsContainer,
} from './sections/DatabaseSections';
import { useDatabaseForm } from './use-database-form';
import { useCreateStorageLimits } from './use-storage-limits';

export type NewInstanceVariant = 'read-replica' | 'point-in-time' | 'snapshot';

export interface NewInstanceSubmission {
  form: DatabaseForm;
  version: EngineVersion | undefined;
  limits: StorageLimits | null;
  /** ISO time for "Custom date and time"; undefined for the latest restorable time. */
  restoreTime: string | undefined;
}

interface NewInstanceFormProps {
  variant: NewInstanceVariant;
  title: string;
  submitLabel: string;
  initial: DatabaseForm;
  /** The source's read-only facts ("Source DB instance", "DB engine"...). */
  source: { label: string; value: string }[];
  /** Point in time only. */
  restore?: { window: RestoreWindow | null; latestRestorableTime: string | null };
  cancelHref: string;
  isSubmitting: boolean;
  onSubmit: (submission: NewInstanceSubmission) => void;
}

/** The form of Create read replica, Restore to point in time and Restore snapshot (instances). */
export function NewInstanceForm({
  variant,
  title,
  submitLabel,
  initial,
  source,
  restore,
  cancelHref,
  isSubmitting,
  onSubmit,
}: NewInstanceFormProps) {
  const navigate = useNavigate();
  const state = useDatabaseForm(() => initial);
  const { form, errors, setErrors, version } = state;
  const storage = useCreateStorageLimits(form);
  const [restoreTime, setRestoreTime] = useState(() =>
    initialRestoreTime(restore?.latestRestorableTime ?? null),
  );
  const [restoreTimeError, setRestoreTimeError] = useState<string | null>(null);
  const replica = variant === 'read-replica';
  const restoring = !replica;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;
    const validation = validateDatabaseForm(form, {
      kind: 'instance',
      credentials: 'none',
      storage: true,
      storageLimits: storage.limits,
      instanceClass: true,
      serverlessCapacity: false,
      databaseName: false,
      port: true,
      windows: restoring,
      tags: true,
    });
    const timeError = restore ? validateRestoreTime(restoreTime, restore.window) : null;
    setErrors(validation);
    setRestoreTimeError(timeError);
    if (hasErrors(validation) || timeError) return;
    onSubmit({
      form,
      version,
      limits: storage.limits,
      restoreTime: restore ? toRestoreTime(restoreTime) : undefined,
    });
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
                kind="instance"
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
              <IdentifierField
                {...props}
                kind="instance"
                description={
                  replica
                    ? 'Type a name for your read replica DB instance. The name must be unique across all DB instances owned by your AWS account in the current AWS Region.'
                    : undefined
                }
              />
            </SpaceBetween>
          </Container>
          <InstanceConfigurationContainer {...props} template={null} />
          <Container header={<Header variant="h2">Availability & durability</Header>}>
            <DeploymentField {...props} variant="radio" />
          </Container>
          <StorageContainer {...props} storage={storage} />
          <ConnectivityContainer
            {...props}
            kind="instance"
            show={{
              subnetGroup: restoring,
              publicAccess: true,
              securityGroups: true,
              availabilityZone: form.deployment === 'single-az',
              port: true,
            }}
          />
          {restoring && (
            <Container header={<Header variant="h2">Database authentication</Header>}>
              <DatabaseAuthenticationField {...props} />
            </Container>
          )}
          {replica && <MonitoringContainer {...props} showKmsKey={false} showLogExports={false} />}
          <ExpandableSection
            variant="container"
            headerText="Additional configuration"
            defaultExpanded
          >
            <SpaceBetween size="l">
              <ParameterGroupField {...props} />
              {restoring && <OptionGroupField {...props} />}
              {restoring && (
                <SpaceBetween size="l">
                  <Header variant="h3">Backup</Header>
                  <BackupFields {...props} kind="instance" />
                </SpaceBetween>
              )}
              <LogExportsField {...props} />
              <MaintenanceFields {...props} showWindow={false} />
              <DeletionProtectionField {...props} />
            </SpaceBetween>
          </ExpandableSection>
          <TagsContainer {...props} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
