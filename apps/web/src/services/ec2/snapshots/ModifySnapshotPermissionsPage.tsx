import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { SharedAccountsEditor, sharedAccountErrors } from '../components/SharedAccountsEditor';
import { ec2Paths } from '../ec2-paths';
import { useDataProtectionSettings } from '../settings/settings-queries';
import { resourceTitle } from '../volumes/volume-format';
import { SnapshotLoader } from './SnapshotLoader';
import { snapshotsApi } from './snapshots-api';
import { useSnapshotPermissions, useSnapshotSettingMutation } from './snapshots-queries';
import type {
  SnapshotPermissionChanges,
  SnapshotPermissions,
  SnapshotSummary,
} from './snapshots-types';

type Sharing = 'public' | 'private';

function ModifyPermissionsForm({
  snapshot,
  permissions,
}: {
  snapshot: SnapshotSummary;
  permissions: SnapshotPermissions;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const dataProtection = useDataProtectionSettings();
  const save = useSnapshotSettingMutation((changes: SnapshotPermissionChanges) =>
    snapshotsApi.changePermissions(snapshot.snapshotId, changes),
  );
  // Kept as loaded: a save sends only what the user changed since then
  const [loaded] = useState(permissions);
  const [sharing, setSharing] = useState<Sharing>(loaded.public ? 'public' : 'private');
  const [accountIds, setAccountIds] = useState<string[]>(loaded.accountIds);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = sharedAccountErrors(accountIds);
  const blockState = dataProtection.data?.snapshotBlockPublicAccessState ?? 'unblocked';
  const publicBlockedReason = snapshot.encrypted
    ? 'An encrypted snapshot cannot be public.'
    : blockState === 'unblocked'
      ? undefined
      : 'Block public access for EBS snapshots is on in the EC2 settings.';
  const backPath = ec2Paths.snapshot(snapshot.snapshotId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (errors.some((error) => error !== undefined)) return;
    const isPublic = sharing === 'public';
    const nextIds = accountIds.map((accountId) => accountId.trim());
    save.mutate(
      {
        public: isPublic === loaded.public ? undefined : isPublic,
        addedAccountIds: nextIds.filter((accountId) => !loaded.accountIds.includes(accountId)),
        removedAccountIds: loaded.accountIds.filter((accountId) => !nextIds.includes(accountId)),
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully updated the permissions of snapshot ${snapshot.snapshotId}.`,
          });
          navigate(backPath);
        },
        onError: (error) =>
          reportError(error, `Failed to update the permissions of snapshot ${snapshot.snapshotId}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Modify permissions" />}
            description={`Choose who can create volumes from ${resourceTitle(snapshot.snapshotId, snapshot.name)}.`}
          >
            Modify permissions
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Modify permissions"
            isSubmitting={save.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Snapshot permissions</Header>}>
            <FormField label="Sharing options" info={<InfoLink topic="Sharing options" />}>
              <RadioGroup
                ariaLabel="Sharing options"
                value={sharing}
                items={[
                  {
                    value: 'private',
                    label: 'Private',
                    description:
                      'Only you and the accounts that you share the snapshot with can use it.',
                  },
                  {
                    value: 'public',
                    label: 'Public',
                    description:
                      publicBlockedReason ??
                      'Every AWS account can copy the snapshot and create volumes from it.',
                    disabled: publicBlockedReason !== undefined && sharing !== 'public',
                  },
                ]}
                onChange={({ detail }) => setSharing(detail.value as Sharing)}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                counter={`(${accountIds.length})`}
                description="The AWS accounts that can copy the snapshot and create volumes from it."
              >
                Shared accounts
              </Header>
            }
          >
            <SharedAccountsEditor
              accountIds={accountIds}
              errors={isSubmitted ? errors : []}
              empty="This snapshot is not shared with any account."
              onChange={setAccountIds}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

function PermissionsLoader({ snapshot }: { snapshot: SnapshotSummary }) {
  const permissions = useSnapshotPermissions(snapshot.snapshotId);
  if (permissions.isPending) return <LoadingState text="Loading snapshot permissions" />;
  if (permissions.error) {
    return (
      <ResourceErrorAlert
        error={permissions.error}
        resourceLabel="snapshot permissions"
        onRetry={() => void permissions.refetch()}
      />
    );
  }
  return <ModifyPermissionsForm snapshot={snapshot} permissions={permissions.data} />;
}

export function ModifySnapshotPermissionsPage() {
  const { snapshotId = '' } = useParams();
  return (
    <SnapshotLoader snapshotId={snapshotId}>
      {(snapshot) => <PermissionsLoader snapshot={snapshot} />}
    </SnapshotLoader>
  );
}
