import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { formatGiB, formatStateLabel } from '../ec2-format';
import {
  TAGS_DESCRIPTION,
  createFormTagsHint,
  toEc2Tags,
  validateEc2TagDrafts,
} from '../volumes/ebs-tags';
import { resourceTitle } from '../volumes/volume-format';
import { useInstanceOptions, useVolumes } from '../volumes/volumes-queries';
import { MAX_SNAPSHOT_DESCRIPTION_LENGTH } from './snapshot-format';
import { useCreateSnapshots } from './snapshots-queries';
import { CREATE_SNAPSHOT_SEARCH_PARAMS } from './snapshots-routes';
import type { CreateSnapshotInput } from './snapshots-types';

import '../volumes/ebs-forms.css';

// A snapshot is taken of a settled volume, and CreateSnapshots of a running or stopped instance
const SNAPSHOT_VOLUME_STATES = new Set(['available', 'in-use']);
const SNAPSHOT_INSTANCE_STATES = new Set(['running', 'stopped']);

type ResourceType = 'volume' | 'instance';

export function CreateSnapshotPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createSnapshots = useCreateSnapshots();
  const [resourceType, setResourceType] = useState<ResourceType>('volume');
  const volumes = useVolumes();
  const instances = useInstanceOptions(undefined, { enabled: resourceType === 'instance' });
  const [volumeId, setVolumeId] = useState(
    searchParams.get(CREATE_SNAPSHOT_SEARCH_PARAMS.volumeId) ?? '',
  );
  const [instanceId, setInstanceId] = useState('');
  const [excludeRootVolume, setExcludeRootVolume] = useState(false);
  const [copyTagsFromSource, setCopyTagsFromSource] = useState(false);
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const volumeOptions: SelectProps.Option[] = (volumes.data ?? [])
    .filter((volume) => SNAPSHOT_VOLUME_STATES.has(volume.state ?? ''))
    .map((volume) => ({
      value: volume.volumeId,
      label: resourceTitle(volume.volumeId, volume.name),
      description: `${formatGiB(volume.sizeGiB)} ${volume.volumeType ?? ''}`.trim(),
    }));
  const instanceOptions: SelectProps.Option[] = (instances.data ?? [])
    .filter((instance) => SNAPSHOT_INSTANCE_STATES.has(instance.state ?? ''))
    .map((instance) => ({
      value: instance.instanceId,
      label: resourceTitle(instance.instanceId, instance.name),
      tags: [formatStateLabel(instance.state)],
    }));
  const tagErrors = validateEc2TagDrafts(tags);
  const sourceError =
    resourceType === 'volume'
      ? volumeOptions.some((option) => option.value === volumeId)
        ? undefined
        : 'Choose a volume.'
      : instanceOptions.some((option) => option.value === instanceId)
        ? undefined
        : 'Choose an instance.';
  const descriptionError =
    description.length > MAX_SNAPSHOT_DESCRIPTION_LENGTH
      ? `The description can have up to ${MAX_SNAPSHOT_DESCRIPTION_LENGTH} characters.`
      : undefined;

  function input(): CreateSnapshotInput {
    const details = { description: description || undefined, tags: toEc2Tags(tags) };
    return resourceType === 'volume'
      ? { resourceType, volumeId, ...details }
      : { resourceType, instanceId, excludeRootVolume, copyTagsFromSource, ...details };
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (sourceError || descriptionError || tagErrors.some((error) => error !== null)) return;
    createSnapshots.mutate(input(), {
      onSuccess: (snapshots) => {
        const ids = snapshots.map((snapshot) => snapshot.snapshotId);
        notify({
          type: 'success',
          content:
            ids.length === 1
              ? `Successfully created snapshot ${ids[0]}.`
              : `Successfully created snapshots ${ids.join(', ')}.`,
        });
        navigate(ec2Paths.snapshots);
      },
      onError: (error) => reportError(error, 'Failed to create snapshot'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create snapshot" />}
            description="Create a point-in-time snapshot of an EBS volume and use it as a baseline for new volumes or for data backup. You can create snapshots from an individual volume, or you can create multi-volume snapshots from all of the volumes attached to an instance."
          >
            Create snapshot
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create snapshot"
            isSubmitting={createSnapshots.isPending}
            onCancel={() => navigate(ec2Paths.snapshots)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Source</Header>}>
            <SpaceBetween size="l">
              <FormField label="Resource type" info={<InfoLink topic="Resource type" />}>
                <Tiles
                  ariaLabel="Resource type"
                  columns={2}
                  value={resourceType}
                  items={[
                    {
                      value: 'volume',
                      label: 'Volume',
                      description: 'Create a snapshot from a specific volume.',
                    },
                    {
                      value: 'instance',
                      label: 'Instance',
                      description: 'Create multi-volume snapshots from an instance.',
                    },
                  ]}
                  onChange={({ detail }) => setResourceType(detail.value as ResourceType)}
                />
              </FormField>
              {resourceType === 'volume' ? (
                <FormField
                  label="Volume ID"
                  description="The volume from which to create the snapshot."
                  errorText={isSubmitted ? sourceError : undefined}
                  controlId="snapshot-volume"
                >
                  <SpaceBetween direction="horizontal" size="xs">
                    <div className="playground-ebs-field-wide playground-ebs-field-fill">
                      <Select
                        controlId="snapshot-volume"
                        placeholder="Select a volume"
                        empty="No volumes"
                        filteringType="auto"
                        options={volumeOptions}
                        selectedOption={
                          volumeOptions.find((option) => option.value === volumeId) ?? null
                        }
                        statusType={volumes.isPending ? 'loading' : 'finished'}
                        loadingText="Loading volumes"
                        invalid={isSubmitted && Boolean(sourceError)}
                        onChange={({ detail }) => setVolumeId(detail.selectedOption.value ?? '')}
                      />
                    </div>
                    <Button
                      iconName="refresh"
                      ariaLabel="Refresh volumes"
                      formAction="none"
                      onClick={() => void volumes.refetch()}
                    />
                  </SpaceBetween>
                </FormField>
              ) : (
                <SpaceBetween size="l">
                  <FormField
                    label="Instance ID"
                    description="The instance from which to create the snapshots."
                    errorText={isSubmitted ? sourceError : undefined}
                    controlId="snapshot-instance"
                  >
                    <div className="playground-ebs-field-wide">
                      <Select
                        controlId="snapshot-instance"
                        placeholder="Select an instance"
                        empty="No running or stopped instances"
                        filteringType="auto"
                        options={instanceOptions}
                        selectedOption={
                          instanceOptions.find((option) => option.value === instanceId) ?? null
                        }
                        statusType={instances.isPending ? 'loading' : 'finished'}
                        loadingText="Loading instances"
                        invalid={isSubmitted && Boolean(sourceError)}
                        onChange={({ detail }) => setInstanceId(detail.selectedOption.value ?? '')}
                      />
                    </div>
                  </FormField>
                  <Checkbox
                    checked={excludeRootVolume}
                    description="Exclude the root volume from the multi-volume snapshot set."
                    onChange={({ detail }) => setExcludeRootVolume(detail.checked)}
                  >
                    Exclude root volume
                  </Checkbox>
                  <Checkbox
                    checked={copyTagsFromSource}
                    description="Copy the tags from the source volumes to the snapshots."
                    onChange={({ detail }) => setCopyTagsFromSource(detail.checked)}
                  >
                    Copy tags from source volume
                  </Checkbox>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Snapshot details</Header>}>
            <FormField
              label="Description"
              description="Add a description for your snapshot."
              constraintText={descriptionError ? undefined : '255 characters maximum'}
              errorText={descriptionError}
              controlId="snapshot-description"
            >
              <div className="playground-ebs-field-wide">
                <Input
                  controlId="snapshot-description"
                  value={description}
                  invalid={Boolean(descriptionError)}
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </div>
            </FormField>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Tags" />} description={TAGS_DESCRIPTION}>
                Tags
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
