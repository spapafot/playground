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
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useDataProtectionSettings } from '../settings/settings-queries';
import { TAGS_DESCRIPTION, createFormTagsHint, toEc2Tags, validateEc2TagDrafts } from './ebs-tags';
import { resourceTitle } from './volume-format';
import {
  defaultVolumeSettingsDraft,
  limitsOf,
  toVolumeSettings,
  validateVolumeSettings,
  type VolumeSettingsDraft,
} from './volume-type-limits';
import { VolumeSettingsFields } from './VolumeSettingsFields';
import { useCopyVolume, useVolume } from './volumes-queries';
import type { VolumeSummary } from './volumes-types';

/** The form starts from the source volume's own settings. */
function toDraft(volume: VolumeSummary): VolumeSettingsDraft {
  const defaults = defaultVolumeSettingsDraft();
  const limits = limitsOf(volume.volumeType);
  return {
    volumeType: limits.value,
    size: String(volume.sizeGiB ?? defaults.size),
    iops: limits.iops ? String(volume.iops ?? limits.iops.default) : '',
    throughput: limits.throughput ? String(volume.throughput ?? limits.throughput.default) : '',
  };
}

function CopyVolumeForm({ volume }: { volume: VolumeSummary }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const copyVolume = useCopyVolume(volume.volumeId);
  const dataProtection = useDataProtectionSettings();
  const [settings, setSettings] = useState(() => toDraft(volume));
  const [encrypted, setEncrypted] = useState(volume.encrypted);
  const [multiAttach, setMultiAttach] = useState(volume.multiAttachEnabled);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const encryptedByDefault = dataProtection.data?.ebsEncryptionByDefault ?? false;
  const mustEncrypt = volume.encrypted || encryptedByDefault;
  const limits = limitsOf(settings.volumeType);
  const settingsErrors = validateVolumeSettings(settings, {
    minSizeGiB: volume.sizeGiB ?? undefined,
    minSizeSource: 'source volume',
  });
  const tagErrors = validateEc2TagDrafts(tags);
  const backPath = ec2Paths.volume(volume.volumeId);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.keys(settingsErrors).length > 0 || tagErrors.some((error) => error !== null)) return;
    copyVolume.mutate(
      {
        ...toVolumeSettings(settings),
        encrypted: mustEncrypt || encrypted || undefined,
        multiAttachEnabled: limits.supportsMultiAttach ? multiAttach : undefined,
        tags: toEc2Tags(tags),
      },
      {
        onSuccess: (copy) => {
          notify({
            type: 'success',
            content: `Successfully copied volume ${volume.volumeId} to ${copy.volumeId}.`,
          });
          navigate(ec2Paths.volumes);
        },
        onError: (error) => reportError(error, `Failed to copy volume ${volume.volumeId}`),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Copy volume" />}
            description="Create a volume with the same data in the same Availability Zone."
          >
            Copy volume
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Copy volume"
            isSubmitting={copyVolume.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Volume settings</Header>}>
            <SpaceBetween size="l">
              <FormField label="Source volume" controlId="copy-volume-source">
                <Input
                  controlId="copy-volume-source"
                  value={resourceTitle(volume.volumeId, volume.name)}
                  readOnly
                />
              </FormField>
              <FormField label="Availability Zone" controlId="copy-volume-zone">
                <Input
                  controlId="copy-volume-zone"
                  value={formatValue(volume.availabilityZone)}
                  readOnly
                />
              </FormField>
              <VolumeSettingsFields
                draft={settings}
                errors={isSubmitted ? settingsErrors : {}}
                sizeConstraintText={`Min: ${volume.sizeGiB ?? limits.minSizeGiB} GiB, Max: ${limits.maxSizeGiB} GiB.`}
                onChange={setSettings}
              />
              {limits.supportsMultiAttach && (
                <FormField
                  label="Amazon EBS Multi-Attach"
                  description="Attach the volume to up to 16 instances in the same Availability Zone."
                >
                  <Checkbox
                    checked={multiAttach}
                    onChange={({ detail }) => setMultiAttach(detail.checked)}
                  >
                    Enable Multi-Attach
                  </Checkbox>
                </FormField>
              )}
              <FormField
                label="Encryption"
                info={<InfoLink topic="Encryption" />}
                constraintText={
                  volume.encrypted
                    ? 'The copy of an encrypted volume is always encrypted.'
                    : encryptedByDefault
                      ? 'Your account is set to encrypt new EBS volumes by default.'
                      : undefined
                }
              >
                <Checkbox
                  checked={mustEncrypt || encrypted}
                  disabled={mustEncrypt}
                  onChange={({ detail }) => setEncrypted(detail.checked)}
                >
                  Encrypt this volume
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

export function CopyVolumePage() {
  const { volumeId = '' } = useParams();
  const volume = useVolume(volumeId);

  if (volume.isPending) return <LoadingState text="Loading volume" />;
  if (volume.error) {
    return isNotFound(volume.error) ? (
      <NotFoundState
        title="Volume not found"
        message={`The volume ${volumeId} does not exist.`}
        backHref={ec2Paths.volumes}
        backText="Go to Volumes"
      />
    ) : (
      <ResourceErrorAlert
        error={volume.error}
        resourceLabel="volume"
        onRetry={() => void volume.refetch()}
      />
    );
  }
  return <CopyVolumeForm volume={volume.data} />;
}
