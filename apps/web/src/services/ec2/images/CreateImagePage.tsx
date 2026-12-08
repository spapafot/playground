import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { formatGiB, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useInstance, useInstanceBlockDevices } from '../instances/instances-queries';
import type { InstanceDetail } from '../instances/instances-types';
import { createFormTagsHint, toEc2Tags, validateEc2TagDrafts } from '../volumes/ebs-tags';
import { resourceTitle, yesNo } from '../volumes/volume-format';
import { AMI_NAME_CONSTRAINT, amiDescriptionError, amiNameError } from './ami-rules';
import { useCreateImage } from './images-queries';

function optionalYesNo(value: boolean | null): string {
  return value === null ? MISSING_VALUE : yesNo(value);
}

function InstanceVolumesTable({ instanceId }: { instanceId: string }) {
  const blockDevices = useInstanceBlockDevices(instanceId);
  return (
    <Table
      items={blockDevices.data ?? []}
      trackBy="deviceName"
      loading={blockDevices.isPending}
      loadingText="Loading volumes"
      variant="container"
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Instance volumes" />}
          description="During the image creation process, Amazon EC2 creates a snapshot of each of the above volumes."
        >
          Instance volumes
        </Header>
      }
      empty={
        <EmptyState
          title="No volumes"
          description={
            blockDevices.error
              ? blockDevices.error.message
              : 'This instance has no EBS volumes attached.'
          }
        />
      }
      columnDefinitions={[
        { id: 'storageType', header: 'Storage type', cell: () => 'EBS' },
        {
          id: 'device',
          header: 'Device',
          cell: (device) => formatValue(device.deviceName),
          isRowHeader: true,
        },
        { id: 'volume', header: 'Volume', cell: (device) => formatValue(device.volumeId) },
        { id: 'size', header: 'Size', cell: (device) => formatGiB(device.sizeGiB) },
        {
          id: 'volumeType',
          header: 'Volume type',
          cell: (device) => formatValue(device.volumeType),
        },
        {
          id: 'deleteOnTermination',
          header: 'Delete on termination',
          cell: (device) => optionalYesNo(device.deleteOnTermination),
        },
        { id: 'encrypted', header: 'Encrypted', cell: (device) => optionalYesNo(device.encrypted) },
      ]}
    />
  );
}

function CreateImageForm({ instance }: { instance: InstanceDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createImage = useCreateImage();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [reboot, setReboot] = useState(true);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const nameError = amiNameError(name);
  const descriptionError = amiDescriptionError(description);
  const tagErrors = validateEc2TagDrafts(tags);
  const backPath = ec2Paths.instance(instance.instanceId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (nameError || descriptionError || tagErrors.some((error) => error !== null)) return;
    createImage.mutate(
      {
        instanceId: instance.instanceId,
        name,
        description: description || undefined,
        noReboot: !reboot,
        tags: toEc2Tags(tags),
      },
      {
        onSuccess: (imageId) => {
          notify({
            type: 'success',
            content: `Currently creating AMI ${imageId} from instance ${instance.instanceId}. Check that the AMI status is 'Available' before deleting the instance or carrying out other actions related to this AMI.`,
          });
          navigate(backPath);
        },
        onError: (error) => reportError(error, 'Failed to create image'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create image" />}
            description="An image (also referred to as AMI) defines the programs and settings that are applied when you launch an EC2 instance. You can create an image from the configuration of an existing instance."
          >
            Create image
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create image"
            isSubmitting={createImage.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Image details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Instance ID" controlId="create-image-instance">
                <Input
                  controlId="create-image-instance"
                  value={resourceTitle(instance.instanceId, instance.name)}
                  readOnly
                />
              </FormField>
              <FormField
                label="Image name"
                constraintText={isSubmitted && nameError ? undefined : AMI_NAME_CONSTRAINT}
                errorText={isSubmitted ? nameError : undefined}
                controlId="create-image-name"
              >
                <Input
                  controlId="create-image-name"
                  value={name}
                  invalid={isSubmitted && Boolean(nameError)}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Image description - <i>optional</i>
                  </>
                }
                constraintText={descriptionError ? undefined : 'Maximum 255 characters'}
                errorText={descriptionError}
                controlId="create-image-description"
              >
                <Textarea
                  controlId="create-image-description"
                  value={description}
                  rows={2}
                  invalid={Boolean(descriptionError)}
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
              <Checkbox
                checked={reboot}
                description="When selected, Amazon EC2 reboots the instance so that data is at rest when snapshots of the attached volumes are taken. This ensures data consistency."
                onChange={({ detail }) => setReboot(detail.checked)}
              >
                Reboot instance
              </Checkbox>
            </SpaceBetween>
          </Container>
          <InstanceVolumesTable instanceId={instance.instanceId} />
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Tags" />}
                description="A tag is a label that you assign to an AWS resource. The tags are applied to the image and to the snapshots that are created with it."
              >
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

/** Instances > Actions > Image and templates > Create image. */
export function CreateImagePage() {
  const { instanceId = '' } = useParams();
  const instance = useInstance(instanceId);

  if (instance.isPending) return <LoadingState text="Loading instance" />;
  if (instance.error) {
    return isNotFound(instance.error) ? (
      <NotFoundState
        title="Instance not found"
        message={`The instance ${instanceId} does not exist.`}
        backHref={ec2Paths.instances}
        backText="Go to Instances"
      />
    ) : (
      <ResourceErrorAlert
        error={instance.error}
        resourceLabel="instance"
        onRetry={() => void instance.refetch()}
      />
    );
  }
  return <CreateImageForm instance={instance.data} />;
}
