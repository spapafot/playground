import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import {
  TAGS_DESCRIPTION,
  createFormTagsHint,
  toEc2Tags,
  validateEc2TagDrafts,
} from '../volumes/ebs-tags';
import { resourceTitle } from '../volumes/volume-format';
import { MAX_SNAPSHOT_DESCRIPTION_LENGTH } from './snapshot-format';
import { useCopySnapshot, useSnapshot } from './snapshots-queries';
import type { SnapshotSummary } from './snapshots-types';

/** The emulator runs one Region, so a copy always lands in it. */
const REGION = 'us-east-1';

/** The console's default description of a copy. */
function copyDescription(snapshot: SnapshotSummary): string {
  const text = `[Copied ${snapshot.snapshotId} from ${REGION}]`;
  return snapshot.description ? `${text} ${snapshot.description}` : text;
}

function CopySnapshotForm({ snapshot }: { snapshot: SnapshotSummary }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copySnapshot = useCopySnapshot(snapshot.snapshotId);
  const [description, setDescription] = useState(() =>
    copyDescription(snapshot).slice(0, MAX_SNAPSHOT_DESCRIPTION_LENGTH),
  );
  const [encrypted, setEncrypted] = useState(snapshot.encrypted);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const tagErrors = validateEc2TagDrafts(tags);
  const descriptionError =
    description.length > MAX_SNAPSHOT_DESCRIPTION_LENGTH
      ? `The description can have up to ${MAX_SNAPSHOT_DESCRIPTION_LENGTH} characters.`
      : undefined;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (descriptionError || tagErrors.some((error) => error !== null)) return;
    copySnapshot.mutate(
      {
        description: description || undefined,
        // CopySnapshot refuses Encrypted=false, so an unencrypted copy leaves it out
        encrypted: snapshot.encrypted || encrypted || undefined,
        tags: toEc2Tags(tags),
      },
      {
        onSuccess: (copyId) => {
          notify({
            type: 'success',
            content: `Successfully copied snapshot ${snapshot.snapshotId} to ${copyId}.`,
          });
          navigate(ec2Paths.snapshots);
        },
        onError: (error) => reportError(error, `Failed to copy snapshot ${snapshot.snapshotId}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Copy snapshot" />}
            description="Copy a snapshot to the same Region or to another Region."
          >
            Copy snapshot
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Copy snapshot"
            isSubmitting={copySnapshot.isPending}
            onCancel={() => navigate(ec2Paths.snapshot(snapshot.snapshotId))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Snapshot details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Source snapshot" controlId="copy-source">
                <Input
                  controlId="copy-source"
                  value={resourceTitle(snapshot.snapshotId, snapshot.name)}
                  readOnly
                />
              </FormField>
              <FormField
                label="Description"
                constraintText={descriptionError ? undefined : '255 characters maximum'}
                errorText={descriptionError}
                controlId="copy-description"
              >
                <Input
                  controlId="copy-description"
                  value={description}
                  invalid={Boolean(descriptionError)}
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
              <FormField
                label="Destination Region"
                description="The emulator runs in one Region."
                controlId="copy-region"
              >
                <Input controlId="copy-region" value={REGION} readOnly />
              </FormField>
              <FormField
                label="Encryption"
                info={<InfoLink topic="Encryption" />}
                constraintText={
                  snapshot.encrypted
                    ? 'The copy of an encrypted snapshot is always encrypted.'
                    : undefined
                }
              >
                <Checkbox
                  checked={snapshot.encrypted || encrypted}
                  disabled={snapshot.encrypted}
                  onChange={({ detail }) => setEncrypted(detail.checked)}
                >
                  Encrypt this snapshot
                </Checkbox>
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Tags" />} description={TAGS_DESCRIPTION}>
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              keyErrors={isSubmitted ? tagErrors : {}}
              additionalInfo={createFormTagsHint}
              onChange={setTags}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CopySnapshotPage() {
  const { snapshotId = '' } = useParams();
  const snapshot = useSnapshot(snapshotId);

  if (snapshot.isPending) return <LoadingState text="Loading snapshot" />;
  if (snapshot.error) {
    return isNotFound(snapshot.error) ? (
      <NotFoundState
        title="Snapshot not found"
        message={`The snapshot ${snapshotId} does not exist.`}
        backHref={ec2Paths.snapshots}
        backText="Go to Snapshots"
      />
    ) : (
      <ResourceErrorAlert
        error={snapshot.error}
        resourceLabel="snapshot"
        onRetry={() => void snapshot.refetch()}
      />
    );
  }
  return <CopySnapshotForm snapshot={snapshot.data} />;
}
