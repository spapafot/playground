import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { TagDraft } from '../../../utils/tags';
import { AvailabilityZoneSelect } from '../components/AvailabilityZoneSelect';
import { formatGiB } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { useDataProtectionSettings } from '../settings/settings-queries';
import { useAvailabilityZones } from '../shared/network-queries';
import { useSnapshots } from '../snapshots/snapshots-queries';
import type { SnapshotSummary } from '../snapshots/snapshots-types';
import { TAGS_DESCRIPTION, createFormTagsHint, toEc2Tags, validateEc2TagDrafts } from './ebs-tags';
import { resourceTitle } from './volume-format';
import {
  changeVolumeType,
  defaultVolumeSettingsDraft,
  limitsOf,
  toVolumeSettings,
  validateVolumeSettings,
} from './volume-type-limits';
import { VolumeSettingsFields } from './VolumeSettingsFields';
import { useCreateVolume } from './volumes-queries';
import { CREATE_VOLUME_SEARCH_PARAMS } from './volumes-routes';

const NO_SNAPSHOT_OPTION = { value: '', label: "Don't create volume from a snapshot" };
const STANDARD_TIER = 'standard';

/** An archived snapshot has to be restored before a volume can start from it. */
function canCreateVolumeFrom(snapshot: SnapshotSummary): boolean {
  const isReadable =
    snapshot.storageTier === null ||
    snapshot.storageTier === STANDARD_TIER ||
    snapshot.tiering?.restoreExpiryTime != null;
  return snapshot.state === 'completed' && isReadable;
}

function toSnapshotOption(snapshot: SnapshotSummary) {
  return {
    value: snapshot.snapshotId,
    label: resourceTitle(snapshot.snapshotId, snapshot.name),
    description: snapshot.description ?? undefined,
    labelTag: formatGiB(snapshot.volumeSizeGiB),
  };
}

function selectStatus(snapshots: UseQueryResult<unknown>) {
  if (snapshots.isPending) return 'loading';
  return snapshots.isError ? 'error' : 'finished';
}

export function CreateVolumePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createVolume = useCreateVolume();
  const zones = useAvailabilityZones();
  const dataProtection = useDataProtectionSettings();
  const [settings, setSettings] = useState(defaultVolumeSettingsDraft);
  const [searchParams] = useSearchParams();
  const [snapshotId, setSnapshotId] = useState<string | null>(
    searchParams.get(CREATE_VOLUME_SEARCH_PARAMS.snapshotId),
  );
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [encrypted, setEncrypted] = useState(false);
  const [multiAttach, setMultiAttach] = useState(false);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);

  // The first zone is the default, as the console preselects one
  const zone = selectedZone ?? zones.data?.[0]?.zoneName ?? null;
  const encryptedByDefault = dataProtection.data?.ebsEncryptionByDefault ?? false;
  const limits = limitsOf(settings.volumeType);
  const snapshots = useSnapshots('self');
  const usableSnapshots = (snapshots.data ?? []).filter(canCreateVolumeFrom);
  const snapshot = usableSnapshots.find((candidate) => candidate.snapshotId === snapshotId);
  const settingsErrors = validateVolumeSettings(settings, {
    minSizeGiB: snapshot?.volumeSizeGiB ?? undefined,
    minSizeSource: 'snapshot',
  });
  const isUnknownSnapshot = snapshotId !== null && snapshots.data !== undefined && !snapshot;
  // The data of an encrypted snapshot stays encrypted
  const mustEncrypt = encryptedByDefault || (snapshot?.encrypted ?? false);
  const tagErrors = validateEc2TagDrafts(tags);
  const visibleSettingsErrors = isSubmitted ? settingsErrors : {};

  const encryptionNote = encryptedByDefault
    ? 'Your account is set to encrypt new EBS volumes by default.'
    : snapshot?.encrypted
      ? 'A volume from an encrypted snapshot is always encrypted.'
      : undefined;

  /** The snapshot's own size is the smallest one, so the form starts from it. */
  function chooseSnapshot(next: SnapshotSummary | undefined): void {
    setSnapshotId(next?.snapshotId ?? null);
    if (next?.volumeSizeGiB) {
      setSettings((current) =>
        changeVolumeType({ ...current, size: String(next.volumeSizeGiB) }, current.volumeType),
      );
    }
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    const hasErrors =
      isUnknownSnapshot ||
      snapshots.isPending ||
      Object.keys(settingsErrors).length > 0 ||
      tagErrors.some((error) => error !== null) ||
      !zone;
    if (hasErrors || !zone) return;
    createVolume.mutate(
      {
        ...toVolumeSettings(settings),
        availabilityZone: zone,
        snapshotId: snapshot?.snapshotId,
        encrypted: mustEncrypt || encrypted,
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
              <FormField
                label={
                  <>
                    Snapshot ID - <i>optional</i>
                  </>
                }
                info={<InfoLink topic="Snapshot ID" />}
                errorText={
                  isUnknownSnapshot
                    ? `You have no completed snapshot ${snapshotId} in the standard tier. Choose another one.`
                    : undefined
                }
                controlId="volume-snapshot"
              >
                <div className="playground-ebs-field-wide">
                  <Select
                    controlId="volume-snapshot"
                    filteringType="auto"
                    filteringPlaceholder="Find snapshots"
                    options={[
                      NO_SNAPSHOT_OPTION,
                      ...usableSnapshots.map((item) => toSnapshotOption(item)),
                    ]}
                    selectedOption={snapshot ? toSnapshotOption(snapshot) : NO_SNAPSHOT_OPTION}
                    statusType={selectStatus(snapshots)}
                    loadingText="Loading snapshots"
                    errorText="Failed to load your snapshots."
                    recoveryText="Retry"
                    onLoadItems={() => snapshots.isError && void snapshots.refetch()}
                    onChange={({ detail }) =>
                      chooseSnapshot(
                        usableSnapshots.find(
                          (item) => item.snapshotId === detail.selectedOption.value,
                        ),
                      )
                    }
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
                constraintText={encryptionNote}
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
