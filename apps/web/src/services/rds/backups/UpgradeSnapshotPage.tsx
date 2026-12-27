import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { formatValue, isSystemSnapshot } from './backups-format';
import { useSnapshot, useUpgradeSnapshot, useUpgradeTargets } from './backups-queries';
import type { Snapshot, UpgradeTarget } from './backups-types';

const PAGE_TITLE = 'Upgrade snapshot';
const SUMMARY_COLUMNS = 3;

function toOption(target: UpgradeTarget): SelectProps.Option {
  return {
    value: target.version,
    label: target.version,
    description: target.isMajorUpgrade ? 'Major version upgrade' : undefined,
  };
}

function CopyFirstNote({ snapshot }: { snapshot: Snapshot }) {
  return (
    <Alert type="info">
      The upgrade changes this snapshot itself, and you can&apos;t undo it. To keep a snapshot with
      the current engine version too,{' '}
      <RouterLink href={rdsPaths.copySnapshot('instance', snapshot.id)}>copy it</RouterLink> first.
    </Alert>
  );
}

function UpgradeSnapshotForm({ snapshot }: { snapshot: Snapshot }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const targets = useUpgradeTargets(snapshot);
  const upgradeSnapshot = useUpgradeSnapshot();
  const [version, setVersion] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailsPath = rdsPaths.snapshot('instance', snapshot.id);

  // A version chosen before somebody else upgraded the snapshot may no longer be a target
  const chosen = targets.data?.find((target) => target.version === version);
  const isNewest = targets.data?.length === 0;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!chosen) return;
    upgradeSnapshot.mutate(
      { id: snapshot.id, engineVersion: chosen.version },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully started upgrading ${snapshot.id} to ${chosen.version}.`,
          });
          navigate(detailsPath);
        },
        onError: (error) => reportError(error, `Failed to upgrade snapshot ${snapshot.id}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">{PAGE_TITLE}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={upgradeSnapshot.isPending}
            isSubmitDisabled={isNewest}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Settings</Header>}>
          <SpaceBetween size="l">
            <KeyValuePairs
              columns={SUMMARY_COLUMNS}
              items={[
                { label: 'DB snapshot', value: snapshot.id },
                { label: 'Engine', value: formatEngine(snapshot.engine) },
                { label: 'Current engine version', value: formatValue(snapshot.engineVersion) },
              ]}
            />
            {targets.error && (
              <ResourceErrorAlert
                error={targets.error}
                resourceLabel="engine versions"
                onRetry={() => void targets.refetch()}
              />
            )}
            {isNewest && (
              <Alert type="info">There is no newer engine version for this snapshot.</Alert>
            )}
            {!isNewest && (
              <FormField
                label="New engine version"
                description="DB instances that you restore from this snapshot run this version."
                errorText={hasSubmitted && !chosen ? 'Choose an engine version.' : null}
              >
                <Select
                  selectedOption={chosen ? toOption(chosen) : null}
                  options={(targets.data ?? []).map(toOption)}
                  onChange={({ detail }) => setVersion(detail.selectedOption.value ?? null)}
                  placeholder="Choose an engine version"
                  statusType={targets.isPending ? 'loading' : 'finished'}
                  loadingText="Loading engine versions"
                  empty="No engine versions"
                  filteringType="auto"
                  filteringAriaLabel="Filter engine versions"
                />
              </FormField>
            )}
            {!isNewest && <CopyFirstNote snapshot={snapshot} />}
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

/** The address opened by hand for a system snapshot, which the Actions menu refuses. */
function SystemSnapshotNote({ snapshot }: { snapshot: Snapshot }) {
  return (
    <ContentLayout header={<Header variant="h1">{PAGE_TITLE}</Header>}>
      <Alert type="info">
        {snapshot.id} is a system snapshot, which can&apos;t be upgraded.{' '}
        <RouterLink href={rdsPaths.copySnapshot('instance', snapshot.id)}>Copy it</RouterLink> and
        upgrade the copy.
      </Alert>
    </ContentLayout>
  );
}

/** Upgrade snapshot, built without a capture; only manual DB instance snapshots have it. */
export function UpgradeSnapshotPage() {
  const { id = '' } = useParams();
  const { data: snapshot, error, isPending, refetch } = useSnapshot('instance', id);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Snapshot not found"
        message={`The snapshot ${id} does not exist.`}
        backHref={rdsPaths.snapshots}
        backText="View snapshots"
      />
    );
  }
  if (error || isPending) {
    return (
      <ContentLayout header={<Header variant="h1">{PAGE_TITLE}</Header>}>
        {error ? (
          <ResourceErrorAlert
            error={error}
            resourceLabel="snapshot"
            onRetry={() => void refetch()}
          />
        ) : (
          <LoadingState text="Loading snapshot" />
        )}
      </ContentLayout>
    );
  }
  if (isSystemSnapshot(snapshot)) return <SystemSnapshotNote snapshot={snapshot} />;
  return <UpgradeSnapshotForm snapshot={snapshot} />;
}
