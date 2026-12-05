import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { AvailabilityZoneSelect } from '../components/AvailabilityZoneSelect';
import { ec2Paths } from '../ec2-paths';
import { useDataProtectionSettings } from '../settings/settings-queries';
import { useAvailabilityZones } from '../shared/network-queries';
import { TAGS_DESCRIPTION, createFormTagsHint, toEc2Tags, validateEc2TagDrafts } from './ebs-tags';
import {
  defaultVolumeSettingsDraft,
  limitsOf,
  toVolumeSettings,
  validateVolumeSettings,
} from './volume-type-limits';
import { VolumeSettingsFields } from './VolumeSettingsFields';
import { useCreateVolume } from './volumes-queries';

export function CreateVolumePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createVolume = useCreateVolume();
  const zones = useAvailabilityZones();
  const dataProtection = useDataProtectionSettings();
  const [settings, setSettings] = useState(defaultVolumeSettingsDraft);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [encrypted, setEncrypted] = useState(false);
  const [multiAttach, setMultiAttach] = useState(false);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);

  // The first zone is the default, as the console preselects one
  const zone = selectedZone ?? zones.data?.[0]?.zoneName ?? null;
  const encryptedByDefault = dataProtection.data?.ebsEncryptionByDefault ?? false;
  const limits = limitsOf(settings.volumeType);
  const settingsErrors = validateVolumeSettings(settings);
  const tagErrors = validateEc2TagDrafts(tags);
  const visibleSettingsErrors = isSubmitted ? settingsErrors : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    const hasErrors =
      Object.keys(settingsErrors).length > 0 || tagErrors.some((error) => error !== null) || !zone;
    if (hasErrors || !zone) return;
    createVolume.mutate(
      {
        ...toVolumeSettings(settings),
        availabilityZone: zone,
        encrypted: encryptedByDefault || encrypted,
        multiAttachEnabled: limits.supportsMultiAttach ? multiAttach : undefined,
        tags: toEc2Tags(tags),
      },
      {
        onSuccess: (volume) => {
          notify({ type: 'success', content: `Successfully created volume ${volume.volumeId}.` });
          navigate(ec2Paths.volumes);
        },
        onError: (error) => reportError(error, 'Failed to create volume'),
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create volume" />}
            description="Create an Amazon EBS volume to attach to any EC2 instance in the same Availability Zone."
          >
            Create volume
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create volume"
            isSubmitting={createVolume.isPending}
            onCancel={() => navigate(ec2Paths.volumes)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Volume settings</Header>}>
            <SpaceBetween size="l">
              <VolumeSettingsFields
                draft={settings}
                errors={visibleSettingsErrors}
                onChange={setSettings}
              />
              <FormField
                label="Availability Zone"
                info={<InfoLink topic="Availability Zone" />}
                errorText={isSubmitted && !zone ? 'Choose an Availability Zone.' : undefined}
                controlId="volume-zone"
              >
                <div className="playground-ebs-field-wide">
                  <AvailabilityZoneSelect
                    controlId="volume-zone"
                    selectedZone={zone}
                    invalid={isSubmitted && !zone}
                    onChange={setSelectedZone}
                  />
                </div>
              </FormField>
              {limits.supportsMultiAttach && (
                <FormField
                  label="Amazon EBS Multi-Attach"
                  info={<InfoLink topic="Amazon EBS Multi-Attach" />}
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
                description="Use Amazon EBS encryption as an encryption solution for your EBS resources associated with your EC2 instances."
                constraintText={
                  encryptedByDefault
                    ? 'Your account is set to encrypt new EBS volumes by default.'
                    : undefined
                }
              >
                <Checkbox
                  checked={encryptedByDefault || encrypted}
                  disabled={encryptedByDefault}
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
