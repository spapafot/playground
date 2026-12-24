import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { AMI_NAME_CONSTRAINT, amiDescriptionError, amiNameError } from '../images/ami-rules';
import {
  TAGS_DESCRIPTION,
  createFormTagsHint,
  toEc2Tags,
  validateEc2TagDrafts,
} from '../volumes/ebs-tags';
import { resourceTitle } from '../volumes/volume-format';
import {
  DEFAULT_SIZE_GIB,
  defaultVolumeSettingsDraft,
  toVolumeSettings,
  validateVolumeSettings,
} from '../volumes/volume-type-limits';
import { VolumeSettingsFields } from '../volumes/VolumeSettingsFields';
import { SnapshotLoader } from './SnapshotLoader';
import { useCreateImageFromSnapshot } from './snapshots-queries';
import type { CreateImageFromSnapshotInput, SnapshotSummary } from './snapshots-types';

type Architecture = CreateImageFromSnapshotInput['architecture'];
type BootMode = NonNullable<CreateImageFromSnapshotInput['bootMode']>;

const ARCHITECTURE_OPTIONS: Array<{ value: Architecture; label: string }> = [
  { value: 'x86_64', label: 'x86_64' },
  { value: 'arm64', label: 'arm64' },
];
const DEFAULT_BOOT_MODE_VALUE = 'default';
const BOOT_MODE_OPTIONS: Array<{
  value: BootMode | typeof DEFAULT_BOOT_MODE_VALUE;
  label: string;
}> = [
  { value: DEFAULT_BOOT_MODE_VALUE, label: 'Use default' },
  { value: 'legacy-bios', label: 'Legacy BIOS' },
  { value: 'uefi', label: 'UEFI' },
  { value: 'uefi-preferred', label: 'UEFI preferred' },
];
const DEFAULT_ROOT_DEVICE = '/dev/sda1';
const ROOT_DEVICE_PATTERN = /^\/dev\/(sd[a-z]\d*|xvd[a-z]{1,2}\d*)$/;
const NAME_TAKEN_CODE = 'InvalidAMIName.Duplicate';

function isNameTaken(error: ApiError | null): boolean {
  return error?.code === NAME_TAKEN_CODE || /already in use/i.test(error?.message ?? '');
}

function CreateImageForm({ snapshot }: { snapshot: SnapshotSummary }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createImage = useCreateImageFromSnapshot(snapshot.snapshotId);
  const [name, setName] = useState('');
  const [takenName, setTakenName] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [architecture, setArchitecture] = useState<Architecture>('x86_64');
  const [bootMode, setBootMode] = useState<string>(DEFAULT_BOOT_MODE_VALUE);
  const [rootDeviceName, setRootDeviceName] = useState(DEFAULT_ROOT_DEVICE);
  const [settings, setSettings] = useState(() => ({
    ...defaultVolumeSettingsDraft(),
    size: String(snapshot.volumeSizeGiB ?? DEFAULT_SIZE_GIB),
  }));
  const [deleteOnTermination, setDeleteOnTermination] = useState(true);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const nameError =
    amiNameError(name) ??
    (name === takenName ? 'An AMI with this name already exists.' : undefined);
  const descriptionError = amiDescriptionError(description);
  const rootDeviceError = ROOT_DEVICE_PATTERN.test(rootDeviceName.trim())
    ? undefined
    : 'Enter a device name such as /dev/sda1 or /dev/xvda.';
  const bootModeError =
    architecture === 'arm64' && bootMode === 'legacy-bios'
      ? 'An arm64 AMI boots with UEFI only.'
      : undefined;
  const settingsErrors = validateVolumeSettings(settings, {
    minSizeGiB: snapshot.volumeSizeGiB ?? undefined,
    minSizeSource: 'snapshot',
  });
  const tagErrors = validateEc2TagDrafts(tags);
  const hasErrors =
    [nameError, descriptionError, rootDeviceError, bootModeError].some(Boolean) ||
    Object.keys(settingsErrors).length > 0 ||
    tagErrors.some((error) => error !== null);
  const shown = (error: string | undefined) => (isSubmitted ? error : undefined);
  const backPath = ec2Paths.snapshot(snapshot.snapshotId);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setIsSubmitted(true);
    if (hasErrors) return;
    createImage.mutate(
      {
        name,
        description: description || undefined,
        architecture,
        rootDeviceName: rootDeviceName.trim(),
        bootMode: bootMode === DEFAULT_BOOT_MODE_VALUE ? undefined : (bootMode as BootMode),
        ...toVolumeSettings(settings),
        deleteOnTermination,
        tags: toEc2Tags(tags),
      },
      {
        onSuccess: (imageId) => {
          notify({
            type: 'success',
            content: `Successfully created AMI ${imageId} from snapshot ${snapshot.snapshotId}.`,
          });
          navigate(ec2Paths.ami(imageId));
        },
        onError: (error) => {
          if (!isNameTaken(error)) {
            reportError(error, 'Failed to create image');
            return;
          }
          setTakenName(name);
          focusInvalidField(form);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create image from snapshot" />}
            description={`Create an AMI whose root volume starts with the data of ${resourceTitle(snapshot.snapshotId, snapshot.name)}. The snapshot must hold an operating system for instances to start from the AMI.`}
          >
            Create image from snapshot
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
          <Container header={<Header variant="h2">Image settings</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Image name"
                constraintText={shown(nameError) ? undefined : AMI_NAME_CONSTRAINT}
                errorText={shown(nameError)}
                controlId="image-name"
              >
                <Input
                  controlId="image-name"
                  value={name}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                errorText={shown(descriptionError)}
                controlId="image-description"
              >
                <Input
                  controlId="image-description"
                  value={description}
                  onChange={({ detail }) => setDescription(detail.value)}
                />
              </FormField>
              <FormField
                label="Architecture"
                info={<InfoLink topic="Architecture" />}
                controlId="image-architecture"
              >
                <Select
                  controlId="image-architecture"
                  options={ARCHITECTURE_OPTIONS}
                  selectedOption={
                    ARCHITECTURE_OPTIONS.find((option) => option.value === architecture) ?? null
                  }
                  onChange={({ detail }) =>
                    setArchitecture(detail.selectedOption.value as Architecture)
                  }
                />
              </FormField>
              <FormField
                label="Root device name"
                info={<InfoLink topic="Root device name" />}
                errorText={shown(rootDeviceError)}
                controlId="image-root-device"
              >
                <Input
                  controlId="image-root-device"
                  value={rootDeviceName}
                  onChange={({ detail }) => setRootDeviceName(detail.value)}
                />
              </FormField>
              <FormField
                label="Virtualization type"
                description="Current instance types start only from hardware-assisted (HVM) images."
                controlId="image-virtualization"
              >
                <Input
                  controlId="image-virtualization"
                  value="Hardware-assisted virtualization"
                  readOnly
                />
              </FormField>
              <FormField
                label="Boot mode"
                info={<InfoLink topic="Boot mode" />}
                errorText={shown(bootModeError)}
                controlId="image-boot-mode"
              >
                <Select
                  controlId="image-boot-mode"
                  options={BOOT_MODE_OPTIONS}
                  selectedOption={
                    BOOT_MODE_OPTIONS.find((option) => option.value === bootMode) ?? null
                  }
                  onChange={({ detail }) =>
                    setBootMode(detail.selectedOption.value ?? DEFAULT_BOOT_MODE_VALUE)
                  }
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description={`Volume 1 (root volume), created from ${snapshot.snapshotId}.`}
              >
                Block device mappings
              </Header>
            }
          >
            <SpaceBetween size="l">
              <VolumeSettingsFields
                draft={settings}
                errors={isSubmitted ? settingsErrors : {}}
                onChange={setSettings}
              />
              <Checkbox
                checked={deleteOnTermination}
                onChange={({ detail }) => setDeleteOnTermination(detail.checked)}
              >
                Delete on termination
              </Checkbox>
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

export function CreateImageFromSnapshotPage() {
  const { snapshotId = '' } = useParams();
  return (
    <SnapshotLoader snapshotId={snapshotId}>
      {(snapshot) => <CreateImageForm snapshot={snapshot} />}
    </SnapshotLoader>
  );
}
