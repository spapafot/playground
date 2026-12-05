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
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ec2Paths } from '../ec2-paths';
import {
  limitsOf,
  sizeConstraint,
  toVolumeSettings,
  validateVolumeSettings,
  type VolumeSettingsDraft,
} from './volume-type-limits';
import { VolumeSettingsFields } from './VolumeSettingsFields';
import { useModifyVolume, useVolume } from './volumes-queries';
import type { ModifyVolumeInput, VolumeSummary } from './volumes-types';

function draftOf(volume: VolumeSummary): VolumeSettingsDraft {
  const limits = limitsOf(volume.volumeType);
  return {
    volumeType: limits.value,
    size: String(volume.sizeGiB ?? limits.minSizeGiB),
    iops: String(volume.iops ?? limits.iops?.default ?? ''),
    throughput: String(volume.throughput ?? limits.throughput?.default ?? ''),
  };
}

/** Only what changed, so the emulator keeps the other values. */
function changesOf(volume: VolumeSummary, draft: VolumeSettingsDraft): ModifyVolumeInput {
  const target = toVolumeSettings(draft);
  const changes: ModifyVolumeInput = {};
  if (target.volumeType !== volume.volumeType) changes.volumeType = target.volumeType;
  if (target.sizeGiB !== volume.sizeGiB) changes.sizeGiB = target.sizeGiB;
  if (target.iops !== undefined && (changes.volumeType || target.iops !== volume.iops)) {
    changes.iops = target.iops;
  }
  if (
    target.throughput !== undefined &&
    (changes.volumeType || target.throughput !== volume.throughput)
  ) {
    changes.throughput = target.throughput;
  }
  return changes;
}

function ModifyVolumeForm({ volume }: { volume: VolumeSummary }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyVolume = useModifyVolume(volume.volumeId);
  const [draft, setDraft] = useState(() => draftOf(volume));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const currentSize = volume.sizeGiB ?? undefined;
  const errors = validateVolumeSettings(draft, { minSizeGiB: currentSize });
  const hasErrors = Object.keys(errors).length > 0;
  const changes = hasErrors ? {} : changesOf(volume, draft);
  const hasChanges = Object.keys(changes).length > 0;
  const limits = limitsOf(draft.volumeType);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors || !hasChanges) return;
    modifyVolume.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully modified volume ${volume.volumeId}.` });
        navigate(ec2Paths.volume(volume.volumeId));
      },
      onError: (error) => reportError(error, `Failed to modify volume ${volume.volumeId}`),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Modify volume" />}
            description="Modify the volume type, size, and performance of an EBS volume."
          >
            Modify volume
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Modify"
            isSubmitting={modifyVolume.isPending}
            isSubmitDisabled={!hasChanges && !hasErrors}
            onCancel={() => navigate(ec2Paths.volume(volume.volumeId))}
          />
        }
      >
        <Container header={<Header variant="h2">Volume details</Header>}>
          <SpaceBetween size="l">
            <FormField label="Volume ID" controlId="modify-volume-id">
              <Input controlId="modify-volume-id" value={volume.volumeId} readOnly />
            </FormField>
            <VolumeSettingsFields
              draft={draft}
              errors={isSubmitted ? errors : {}}
              sizeConstraintText={`${sizeConstraint(limits)} The size can only grow.`}
              onChange={setDraft}
            />
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

export function ModifyVolumePage() {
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
  return <ModifyVolumeForm volume={volume.data} />;
}
