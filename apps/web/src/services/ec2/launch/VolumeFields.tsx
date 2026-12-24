import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import type { ReactElement } from 'react';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { useSnapshots } from '../snapshots/snapshots-queries';
import {
  NOT_APPLICABLE,
  changeVolumeType,
  iopsConstraint,
  limitsOf,
  throughputConstraint,
} from '../volumes/volume-type-limits';
import type { VolumeTypeName } from '../volumes/volumes-types';
import {
  ROOT_VOLUME_TYPES,
  type DataVolumeDraft,
  type DataVolumeErrors,
  type RootVolumeDraft,
} from './launch-volumes';

const COLUMNS = 3;
const NO_SNAPSHOT_VALUE = '';
const DATA_VOLUME_TYPES: readonly VolumeTypeName[] = [...ROOT_VOLUME_TYPES, 'sc1', 'st1'];
export const ROOT_TYPE_OPTIONS: SelectProps.Option[] = ROOT_VOLUME_TYPES.map(toTypeOption);
export const DATA_TYPE_OPTIONS: SelectProps.Option[] = DATA_VOLUME_TYPES.map(toTypeOption);
const YES_NO_OPTIONS: SelectProps.Option[] = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
];
const ENCRYPTED_OPTIONS: SelectProps.Option[] = [
  { value: 'true', label: 'Encrypted' },
  { value: 'false', label: 'Not encrypted' },
];

function toTypeOption(value: VolumeTypeName): SelectProps.Option {
  return { value, label: value };
}

function selectedOption(options: readonly SelectProps.Option[], value: string) {
  return options.find((option) => option.value === value) ?? null;
}

interface VolumeFieldsProps<Volume extends RootVolumeDraft> {
  /** Starts the control IDs of this volume's fields. */
  idPrefix: string;
  volume: Volume;
  onChange: (volume: Volume) => void;
  errors: DataVolumeErrors | null | undefined;
}

/** The advanced view of one volume besides the root one. */
export function DataVolumeFields(props: VolumeFieldsProps<DataVolumeDraft>) {
  const { idPrefix, volume, onChange, errors } = props;
  const snapshots = useSnapshots('self');
  const snapshotOptions: SelectProps.Option[] = [
    { value: NO_SNAPSHOT_VALUE, label: "Don't use a snapshot" },
    ...(snapshots.data ?? [])
      .filter((snapshot) => snapshot.state === 'completed')
      .map((snapshot) => ({
        value: snapshot.snapshotId,
        label: snapshot.snapshotId,
        description: snapshot.name ?? undefined,
        tags: [`${snapshot.volumeSizeGiB} GiB`],
      })),
  ];

  function chooseSnapshot(snapshotId: string | undefined): void {
    const snapshot = snapshots.data?.find((item) => item.snapshotId === snapshotId);
    // A volume cannot be smaller than the snapshot it is made from
    const minimum = snapshot?.volumeSizeGiB ?? 0;
    onChange({
      ...volume,
      snapshotId: snapshotId || null,
      size: Number(volume.size) < minimum ? String(minimum) : volume.size,
    });
  }

  return (
    <VolumeFieldGrid
      {...props}
      typeOptions={DATA_TYPE_OPTIONS}
      onTypeChange={(volumeType) =>
        onChange({ ...volume, ...changeVolumeType(volume, volumeType) })
      }
      leadingFields={[
        <FormField
          key="device"
          label="Device name"
          controlId={`${idPrefix}-device`}
          errorText={errors?.deviceName}
        >
          <Input
            controlId={`${idPrefix}-device`}
            value={volume.deviceName}
            invalid={Boolean(errors?.deviceName)}
            onChange={({ detail }) => onChange({ ...volume, deviceName: detail.value })}
          />
        </FormField>,
        <FormField key="snapshot" label="Snapshot" controlId={`${idPrefix}-snapshot`}>
          <Select
            controlId={`${idPrefix}-snapshot`}
            filteringType="auto"
            options={snapshotOptions}
            selectedOption={
              selectedOption(snapshotOptions, volume.snapshotId ?? NO_SNAPSHOT_VALUE) ?? {
                value: volume.snapshotId ?? undefined,
                label: volume.snapshotId ?? undefined,
              }
            }
            statusType={snapshots.isPending ? 'loading' : snapshots.isError ? 'error' : 'finished'}
            loadingText="Loading snapshots"
            errorText={snapshots.error?.message}
            onChange={({ detail }) => chooseSnapshot(detail.selectedOption.value)}
          />
        </FormField>,
      ]}
    />
  );
}

/** The advanced view of the root volume, which keeps its device and its AMI's snapshot. */
export function RootVolumeFields({
  encryptionLocked,
  ...props
}: VolumeFieldsProps<RootVolumeDraft> & { encryptionLocked: boolean }) {
  const { volume, onChange } = props;
  return (
    <VolumeFieldGrid
      {...props}
      typeOptions={ROOT_TYPE_OPTIONS}
      encryptionLocked={encryptionLocked}
      onTypeChange={(volumeType) =>
        // The size stays: the AMI's snapshot sets its minimum, not the type
        onChange({ ...volume, ...changeVolumeType(volume, volumeType), size: volume.size })
      }
    />
  );
}

interface VolumeFieldGridProps<Volume extends RootVolumeDraft> extends VolumeFieldsProps<Volume> {
  typeOptions: readonly SelectProps.Option[];
  onTypeChange: (volumeType: VolumeTypeName) => void;
  leadingFields?: ReactElement[];
  encryptionLocked?: boolean;
}

function VolumeFieldGrid<Volume extends RootVolumeDraft>({
  idPrefix,
  volume,
  onChange,
  errors,
  typeOptions,
  onTypeChange,
  leadingFields = [],
  encryptionLocked = false,
}: VolumeFieldGridProps<Volume>) {
  const limits = limitsOf(volume.volumeType);
  return (
    <ColumnLayout columns={COLUMNS}>
      {leadingFields}
      <FormField label="Size (GiB)" controlId={`${idPrefix}-size`} errorText={errors?.size}>
        <Input
          controlId={`${idPrefix}-size`}
          type="number"
          inputMode="numeric"
          value={volume.size}
          invalid={Boolean(errors?.size)}
          onChange={({ detail }) => onChange({ ...volume, size: detail.value })}
        />
      </FormField>
      <FormField label="Volume type" controlId={`${idPrefix}-type`}>
        <Select
          controlId={`${idPrefix}-type`}
          options={typeOptions}
          selectedOption={selectedOption(typeOptions, volume.volumeType)}
          onChange={({ detail }) => onTypeChange(detail.selectedOption.value as VolumeTypeName)}
        />
      </FormField>
      <FormField
        label="IOPS"
        controlId={`${idPrefix}-iops`}
        constraintText={errors?.iops ? undefined : iopsConstraint(limits)}
        errorText={errors?.iops}
      >
        <Input
          controlId={`${idPrefix}-iops`}
          type={limits.iops ? 'number' : 'text'}
          inputMode="numeric"
          disabled={!limits.iops}
          value={limits.iops ? volume.iops : NOT_APPLICABLE}
          invalid={Boolean(errors?.iops)}
          onChange={({ detail }) => onChange({ ...volume, iops: detail.value })}
        />
      </FormField>
      <FormField
        label="Throughput"
        controlId={`${idPrefix}-throughput`}
        constraintText={errors?.throughput ? undefined : throughputConstraint(limits)}
        errorText={errors?.throughput}
      >
        <Input
          controlId={`${idPrefix}-throughput`}
          type={limits.throughput ? 'number' : 'text'}
          inputMode="numeric"
          disabled={!limits.throughput}
          value={limits.throughput ? volume.throughput : NOT_APPLICABLE}
          invalid={Boolean(errors?.throughput)}
          onChange={({ detail }) => onChange({ ...volume, throughput: detail.value })}
        />
      </FormField>
      <FormField label="Delete on termination" controlId={`${idPrefix}-delete`}>
        <Select
          controlId={`${idPrefix}-delete`}
          options={YES_NO_OPTIONS}
          selectedOption={selectedOption(YES_NO_OPTIONS, String(volume.deleteOnTermination))}
          onChange={({ detail }) =>
            onChange({ ...volume, deleteOnTermination: detail.selectedOption.value === 'true' })
          }
        />
      </FormField>
      <FormField
        label="Encrypted"
        controlId={`${idPrefix}-encrypted`}
        constraintText={
          !encryptionLocked
            ? undefined
            : volume.encrypted
              ? 'To enable hibernation, the root volume is encrypted.'
              : 'Hibernation needs an encrypted root volume.'
        }
      >
        <Select
          controlId={`${idPrefix}-encrypted`}
          disabled={encryptionLocked && volume.encrypted}
          options={ENCRYPTED_OPTIONS}
          selectedOption={selectedOption(ENCRYPTED_OPTIONS, String(volume.encrypted))}
          onChange={({ detail }) =>
            onChange({ ...volume, encrypted: detail.selectedOption.value === 'true' })
          }
        />
      </FormField>
      {volume.encrypted && (
        <KmsKeyField
          label="KMS key"
          description="Choose a key or enter its ARN or alias. Leave empty to use the default key."
          value={volume.kmsKeyId}
          onChange={(kmsKeyId) => onChange({ ...volume, kmsKeyId })}
        />
      )}
    </ColumnLayout>
  );
}
