import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatGiB, formatStateLabel, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { nextDeviceName, resourceTitle } from './volume-format';
import { ATTACH_VOLUME_SEARCH_PARAMS } from './volumes-routes';
import { useAttachVolume, useInstanceOptions, useVolumes } from './volumes-queries';
import type { InstanceOption, VolumeSummary } from './volumes-types';

// AWS attaches volumes to running and stopped instances; the others are changing state
const ATTACHABLE_INSTANCE_STATES = new Set(['running', 'stopped']);
const DEVICE_NAME_HINT =
  'Recommended device names for Linux: /dev/sda1 for root volume. /dev/sd[f-p] for data volumes.';

function volumeOption(volume: VolumeSummary): SelectProps.Option {
  return {
    value: volume.volumeId,
    label: resourceTitle(volume.volumeId, volume.name),
    description: `${formatGiB(volume.sizeGiB)} ${volume.volumeType ?? ''}`.trim(),
    tags: volume.availabilityZone ? [volume.availabilityZone] : undefined,
  };
}

function instanceOption(instance: InstanceOption): SelectProps.Option {
  return {
    value: instance.instanceId,
    label: resourceTitle(instance.instanceId, instance.name),
    tags: [formatStateLabel(instance.state)],
  };
}

export function AttachVolumePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const volumes = useVolumes();
  const instances = useInstanceOptions();
  const attachVolume = useAttachVolume();
  const preselectedInstanceId = searchParams.get(ATTACH_VOLUME_SEARCH_PARAMS.instanceId);
  const [volumeId, setVolumeId] = useState(
    searchParams.get(ATTACH_VOLUME_SEARCH_PARAMS.volumeId) ?? '',
  );
  const [instanceId, setInstanceId] = useState(preselectedInstanceId ?? '');
  // The device follows the instance's free names until the user types one
  const [typedDevice, setTypedDevice] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const selectedInstance = instances.data?.find((instance) => instance.instanceId === instanceId);
  const selectedVolume = volumes.data?.find((volume) => volume.volumeId === volumeId);
  const zone = selectedVolume?.availabilityZone ?? selectedInstance?.availabilityZone ?? null;
  const volumeChoices = (volumes.data ?? []).filter(
    (volume) =>
      volume.state === 'available' &&
      (!selectedInstance || volume.availabilityZone === selectedInstance.availabilityZone),
  );
  const instanceChoices = (instances.data ?? []).filter(
    (instance) =>
      ATTACHABLE_INSTANCE_STATES.has(instance.state ?? '') &&
      (!zone || instance.availabilityZone === zone),
  );
  const device = typedDevice ?? nextDeviceName(selectedInstance?.deviceNames ?? []);
  const errors = {
    volume: selectedVolume ? undefined : 'Choose a volume.',
    instance: selectedInstance ? undefined : 'Choose an instance.',
    device: device.trim() ? undefined : 'Enter a device name.',
  };
  const cancelPath = preselectedInstanceId
    ? ec2Paths.instance(preselectedInstanceId)
    : ec2Paths.volumes;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!selectedVolume || !selectedInstance || errors.device) return;
    attachVolume.mutate(
      { volumeId: selectedVolume.volumeId, instanceId: selectedInstance.instanceId, device },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully attached volume ${selectedVolume.volumeId} to instance ${selectedInstance.instanceId}.`,
          });
          navigate(ec2Paths.volume(selectedVolume.volumeId));
        },
        onError: (error) =>
          reportError(error, `Failed to attach volume ${selectedVolume.volumeId}`),
      },
    );
  }

  const volumeOptions = volumeChoices.map(volumeOption);
  const instanceOptions = instanceChoices.map(instanceOption);

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Attach volume" />}
            description="Attach a volume to an instance to use it as you would a regular physical hard disk drive."
          >
            Attach volume
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Attach volume"
            isSubmitting={attachVolume.isPending}
            onCancel={() => navigate(cancelPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Basic details</Header>}>
          <SpaceBetween size="l">
            <FormField
              label="Volume ID"
              errorText={isSubmitted ? errors.volume : undefined}
              controlId="attach-volume-id"
            >
              <Select
                controlId="attach-volume-id"
                placeholder="Select a volume"
                empty="No available volumes in this Availability Zone"
                options={volumeOptions}
                selectedOption={
                  selectedVolume
                    ? (volumeOptions.find((option) => option.value === volumeId) ??
                      volumeOption(selectedVolume))
                    : null
                }
                statusType={volumes.isPending ? 'loading' : 'finished'}
                loadingText="Loading volumes"
                filteringType="auto"
                invalid={isSubmitted && Boolean(errors.volume)}
                onChange={({ detail }) => setVolumeId(detail.selectedOption.value ?? '')}
              />
            </FormField>
            <FormField label="Availability Zone" controlId="attach-zone">
              <Input controlId="attach-zone" value={zone ?? MISSING_VALUE} readOnly />
            </FormField>
            <FormField
              label="Instance"
              description="Only instances in the same Availability Zone as the selected volume are displayed."
              errorText={isSubmitted ? errors.instance : undefined}
              controlId="attach-instance"
            >
              <Select
                controlId="attach-instance"
                placeholder="Select an instance"
                empty="No running or stopped instances in this Availability Zone"
                options={instanceOptions}
                selectedOption={
                  selectedInstance
                    ? (instanceOptions.find((option) => option.value === instanceId) ??
                      instanceOption(selectedInstance))
                    : null
                }
                statusType={instances.isPending ? 'loading' : 'finished'}
                loadingText="Loading instances"
                filteringType="auto"
                invalid={isSubmitted && Boolean(errors.instance)}
                onChange={({ detail }) => setInstanceId(detail.selectedOption.value ?? '')}
              />
            </FormField>
            <FormField
              label="Device name"
              info={<InfoLink topic="Device name" />}
              constraintText={DEVICE_NAME_HINT}
              errorText={isSubmitted ? errors.device : undefined}
              controlId="attach-device"
            >
              <Input
                controlId="attach-device"
                value={device}
                invalid={isSubmitted && Boolean(errors.device)}
                onChange={({ detail }) => setTypedDevice(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}
