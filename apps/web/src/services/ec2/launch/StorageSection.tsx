import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { ImageSummary } from '../images/images-types';
import { changeVolumeType, limitsOf } from '../volumes/volume-type-limits';
import type { VolumeTypeName } from '../volumes/volumes-types';
import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';
import { useOpenOnError } from '../../../components/use-open-on-error';
import type { LaunchSectionProps } from './launch-fields';
import {
  defaultRootVolume,
  deviceKey,
  hasEbsRoot,
  imageDataVolumes,
  newDataVolume,
  type DataVolumeDraft,
  type DataVolumeErrors,
  type RootVolumeDraft,
} from './launch-volumes';
import {
  DATA_TYPE_OPTIONS,
  DataVolumeFields,
  ROOT_TYPE_OPTIONS,
  RootVolumeFields,
} from './VolumeFields';

interface StorageSectionProps extends LaunchSectionProps {
  image: ImageSummary | undefined;
}

/** "Root volume, 3000 IOPS, Not encrypted": the IOPS part only where the type has IOPS. */
function volumeText(kind: string, volume: RootVolumeDraft): string {
  const limits = limitsOf(volume.volumeType);
  const parts = [
    kind,
    ...(limits.iops ? [`${volume.iops} IOPS`] : []),
    volume.encrypted ? 'Encrypted' : 'Not encrypted',
  ];
  return parts.join(', ');
}

/** The errors that only the advanced view has a field for. */
function needsAdvancedView(errors: DataVolumeErrors | null | undefined): boolean {
  return Boolean(errors?.iops || errors?.throughput || errors?.deviceName);
}

function hasVolumeErrors(errors: DataVolumeErrors | null | undefined): boolean {
  return Object.values(errors ?? {}).some(Boolean);
}

interface SimpleVolumeRowProps<Volume extends RootVolumeDraft> {
  kind: string;
  volume: Volume;
  typeOptions: readonly SelectProps.Option[];
  errors: DataVolumeErrors | null | undefined;
  onChange: (volume: Volume) => void;
  onTypeChange: (volumeType: VolumeTypeName) => void;
  onRemove?: () => void;
}

/** One line of the simple view: "1x [8] GiB [gp3] Root volume, 3000 IOPS, Not encrypted". */
function SimpleVolumeRow<Volume extends RootVolumeDraft>({
  kind,
  volume,
  typeOptions,
  errors,
  onChange,
  onTypeChange,
  onRemove,
}: SimpleVolumeRowProps<Volume>) {
  // The size takes the ID of the FormField, which goes to every control in it
  const typeControlId = useId();
  return (
    <FormField errorText={errors?.size} stretch>
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Box>1x</Box>
        <Input
          type="number"
          inputMode="numeric"
          ariaLabel={`Storage size for ${volume.deviceName}`}
          value={volume.size}
          invalid={Boolean(errors?.size)}
          onChange={({ detail }) => onChange({ ...volume, size: detail.value })}
        />
        <Box>GiB</Box>
        <Select
          controlId={typeControlId}
          ariaLabel={onRemove ? `Volume type for ${volume.deviceName}` : 'Volume type'}
          options={typeOptions}
          selectedOption={typeOptions.find((option) => option.value === volume.volumeType) ?? null}
          onChange={({ detail }) => onTypeChange(detail.selectedOption.value as VolumeTypeName)}
        />
        <Box>{volumeText(kind, volume)}</Box>
        {onRemove && (
          <Button formAction="none" ariaLabel={`Remove ${volume.deviceName}`} onClick={onRemove}>
            Remove
          </Button>
        )}
      </SpaceBetween>
    </FormField>
  );
}

/** The AMI's own data volumes that no volume of the form replaces. */
function ImageVolumesNote({
  image,
  additionalVolumes,
}: {
  image: ImageSummary | undefined;
  additionalVolumes: readonly DataVolumeDraft[];
}) {
  const replaced = additionalVolumes.map((volume) => deviceKey(volume.deviceName));
  const volumes = imageDataVolumes(image).filter(
    (volume) => !replaced.includes(deviceKey(volume.deviceName ?? '')),
  );
  if (volumes.length === 0) return null;
  const names = volumes.map(
    (volume) => `${volume.deviceName ?? '-'} (${volume.volumeSizeGiB} GiB)`,
  );
  return (
    <Box color="text-body-secondary">
      The AMI also has {names.join(', ')}. The emulator does not create the data volumes of an AMI:
      add a volume to get one.
    </Box>
  );
}

/** "Configure storage" (launch) or "Storage (volumes)" (templates). */
export function StorageSection({ mode, draft, onChange, errors, image }: StorageSectionProps) {
  const { rootVolume, additionalVolumes } = draft;
  const isTemplate = mode === 'template';
  const encryptionLocked = draft.hibernation === true;
  const [isAdvanced, setIsAdvanced] = useOpenOnError(
    needsAdvancedView(errors.rootVolume) ||
      Boolean(errors.additionalVolumes?.some(needsAdvancedView)),
  );
  const showAdvanced = isTemplate || isAdvanced;
  // An instance store root has no volume to configure, but the instance can still have others
  const hasRoot = rootVolume !== null && hasEbsRoot(image);
  const firstDataNumber = hasRoot ? 2 : 1;

  function updateRoot(next: RootVolumeDraft | null): void {
    const isSizeChanged = next && rootVolume && next.size !== rootVolume.size;
    onChange({ rootVolume: isSizeChanged ? { ...next, isSizeTyped: true } : next });
  }

  function updateData(next: DataVolumeDraft): void {
    onChange({
      additionalVolumes: additionalVolumes.map((volume) => (volume.id === next.id ? next : volume)),
    });
  }

  function removeData(id: string): void {
    onChange({ additionalVolumes: additionalVolumes.filter((volume) => volume.id !== id) });
  }

  function addVolume(): void {
    // A template starts without volumes: the first one added is the AMI's root volume
    if (isTemplate && !rootVolume && additionalVolumes.length === 0 && hasEbsRoot(image)) {
      updateRoot({ ...defaultRootVolume(image), encrypted: encryptionLocked });
      return;
    }
    const usedNames = [
      ...(rootVolume ? [rootVolume.deviceName] : []),
      ...imageDataVolumes(image).map((volume) => volume.deviceName ?? ''),
      ...additionalVolumes.map((volume) => volume.deviceName),
    ];
    onChange({ additionalVolumes: [...additionalVolumes, newDataVolume(usedNames)] });
  }

  const title = isTemplate ? 'Storage (volumes)' : 'Configure storage';
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic={title} />}
          actions={
            !isTemplate &&
            (hasRoot || additionalVolumes.length > 0) && (
              <Link onFollow={() => setIsAdvanced(!showAdvanced)}>
                {showAdvanced ? 'Simple' : 'Advanced'}
              </Link>
            )
          }
        >
          {title}
        </Header>
      }
    >
      <SpaceBetween size="m">
        {isTemplate && !rootVolume && additionalVolumes.length === 0 && (
          <Box>
            No volume details are currently included in this template. Add a new volume to include
            it in the launch template
          </Box>
        )}
        {!hasEbsRoot(image) && (
          <Box>The selected AMI has an instance store root volume, which cannot be configured.</Box>
        )}
        {hasRoot &&
          (showAdvanced ? (
            <ErrorOpenedSection
              hasErrors={hasVolumeErrors(errors.rootVolume)}
              headerText={image ? 'Volume 1 (AMI Root)' : 'Volume 1'}
              headerActions={
                isTemplate && (
                  <Button formAction="none" onClick={() => updateRoot(null)}>
                    Remove
                  </Button>
                )
              }
              defaultExpanded
            >
              <RootVolumeFields
                idPrefix="launch-root"
                volume={rootVolume}
                onChange={updateRoot}
                errors={errors.rootVolume}
                encryptionLocked={encryptionLocked}
              />
            </ErrorOpenedSection>
          ) : (
            <SimpleVolumeRow
              kind="Root volume"
              volume={rootVolume}
              typeOptions={ROOT_TYPE_OPTIONS}
              errors={errors.rootVolume}
              onChange={updateRoot}
              onTypeChange={(volumeType) =>
                updateRoot({
                  ...rootVolume,
                  ...changeVolumeType(rootVolume, volumeType),
                  size: rootVolume.size,
                })
              }
            />
          ))}
        {additionalVolumes.map((volume, index) =>
          showAdvanced ? (
            <ErrorOpenedSection
              key={volume.id}
              hasErrors={hasVolumeErrors(errors.additionalVolumes?.[index])}
              headerText={`Volume ${firstDataNumber + index} (Custom)`}
              headerActions={
                <Button
                  formAction="none"
                  ariaLabel={`Remove volume ${firstDataNumber + index}`}
                  onClick={() => removeData(volume.id)}
                >
                  Remove
                </Button>
              }
              defaultExpanded
            >
              <DataVolumeFields
                idPrefix={`launch-volume-${volume.id}`}
                volume={volume}
                onChange={updateData}
                errors={errors.additionalVolumes?.[index]}
              />
            </ErrorOpenedSection>
          ) : (
            <SimpleVolumeRow
              key={volume.id}
              kind="EBS volume"
              volume={volume}
              typeOptions={DATA_TYPE_OPTIONS}
              errors={errors.additionalVolumes?.[index]}
              onChange={updateData}
              onTypeChange={(volumeType) =>
                updateData({ ...volume, ...changeVolumeType(volume, volumeType) })
              }
              onRemove={() => removeData(volume.id)}
            />
          ),
        )}
        <Button formAction="none" onClick={addVolume}>
          Add new volume
        </Button>
        <ImageVolumesNote image={image} additionalVolumes={additionalVolumes} />
      </SpaceBetween>
    </Container>
  );
}
