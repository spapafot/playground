import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { SNAPSHOT_NAME_CONSTRAINT, validateSnapshotName } from '../databases/actions/snapshot-name';
import { type DatabaseKind, rdsPaths } from '../rds-paths';
import { findDefaultRdsKey, isSameKey } from './backups-format';
import { useCopySnapshot, useKmsKeys, useSnapshot } from './backups-queries';
import type { Snapshot } from './backups-types';
import { KmsKeySelect } from './components/KmsKeySelect';

function CopySnapshotForm({ snapshot }: { snapshot: Snapshot }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copySnapshot = useCopySnapshot();
  const { data: keys } = useKmsKeys();
  const [targetId, setTargetId] = useState('');
  const [copyTags, setCopyTags] = useState(false);
  // AWS keeps an encrypted snapshot's copy encrypted, so the choice is locked on for one
  const [encrypt, setEncrypt] = useState(snapshot.encrypted);
  const [keyArn, setKeyArn] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailsPath = rdsPaths.snapshot(snapshot.kind, snapshot.id);

  // Until a key is chosen, the source's key (or aws/rds) is preselected
  const defaultKey =
    (keys ?? []).find((key) => isSameKey(key, snapshot.kmsKeyId)) ?? findDefaultRdsKey(keys ?? []);
  const chosenKeyArn = keyArn ?? defaultKey?.arn ?? null;
  const nameError = hasSubmitted ? validateSnapshotName(targetId) : null;
  const keyError = hasSubmitted && encrypt && !chosenKeyArn ? 'Choose an AWS KMS key.' : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateSnapshotName(targetId) !== null || (encrypt && !chosenKeyArn)) return;
    const target = targetId.trim();
    copySnapshot.mutate(
      {
        kind: snapshot.kind,
        sourceId: snapshot.id,
        input: {
          targetSnapshotId: target,
          copyTags,
          kmsKeyId: encrypt ? (chosenKeyArn ?? undefined) : undefined,
        },
      },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully started copying ${snapshot.id} to ${target}.`,
          });
          navigate(rdsPaths.snapshots);
        },
        onError: (error) => reportError(error, `Failed to copy snapshot ${snapshot.id}`),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Copy snapshot</Header>}
        actions={
          <FormActions
            submitLabel="Copy snapshot"
            isSubmitting={copySnapshot.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Settings</Header>}>
            <SpaceBetween size="l">
              <FormField label="Source DB snapshot">
                <Input value={snapshot.id} readOnly ariaLabel="Source DB snapshot" />
              </FormField>
              <FormField
                label="New DB snapshot identifier"
                description="Identifier for the copy of the snapshot."
                constraintText={SNAPSHOT_NAME_CONSTRAINT}
                errorText={nameError}
              >
                <Input
                  value={targetId}
                  onChange={({ detail }) => setTargetId(detail.value)}
                  ariaLabel="New DB snapshot identifier"
                />
              </FormField>
              <Checkbox
                checked={copyTags}
                onChange={({ detail }) => setCopyTags(detail.checked)}
                description="Copy all tags from the source snapshot to the new snapshot."
              >
                Copy tags
              </Checkbox>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Encryption</Header>}>
            <SpaceBetween size="l">
              <Checkbox
                checked={encrypt}
                disabled={snapshot.encrypted}
                onChange={({ detail }) => setEncrypt(detail.checked)}
                description="Encrypt the copy with an AWS KMS key."
              >
                Enable encryption
              </Checkbox>
              {encrypt && (
                <FormField label="AWS KMS key" errorText={keyError}>
                  <KmsKeySelect
                    keys="all"
                    value={chosenKeyArn}
                    onChange={setKeyArn}
                    invalid={keyError !== null}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Copy snapshot, built without a capture; the copy stays in this Region. */
export function CopySnapshotPage({ kind }: { kind: DatabaseKind }) {
  const { id = '' } = useParams();
  const { data: snapshot, error, isPending, refetch } = useSnapshot(kind, id);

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
      <ContentLayout header={<Header variant="h1">Copy snapshot</Header>}>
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
  return <CopySnapshotForm snapshot={snapshot} />;
}
