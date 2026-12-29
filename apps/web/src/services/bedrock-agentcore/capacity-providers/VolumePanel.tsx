import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { FormPanel } from '../components/FormPanel';
import { OptionalLabel } from '../components/OptionalLabel';
import {
  hasError,
  KMS_KEY_ERROR,
  SNAPSHOT_ERROR,
  takesIops,
  VOLUME_NAME_CONSTRAINT,
  type VolumeDraft,
  volumeErrors,
  volumeIopsConstraint,
  withPersistentVolumeType,
} from './capacity-form';
import { VOLUME_TYPE_OPTIONS, volumeTypeOption } from './capacity-format';
import type { VolumeType } from './capacity-types';
import './capacity-providers.css';
import { EncryptionSelect } from './EncryptionSelect';

const VOLUME_SOURCES = [
  {
    value: 'new',
    label: 'New volume',
    description: 'Creates a blank volume with no existing data.',
  },
  {
    value: 'snapshot',
    label: 'Restore from a snapshot',
    description: 'Creates a volume with restoring data from a snapshot.',
  },
];

interface AmountFieldProps {
  label: string;
  description: string;
  constraintText: string;
  /** Shown behind the field. */
  unit?: string;
  value: string;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}

function AmountField({ unit, value, onChange, ...field }: AmountFieldProps) {
  const input = (
    <Input
      value={value}
      inputMode="numeric"
      onChange={({ detail }) => onChange(detail.value.trim())}
    />
  );
  return (
    <FormField {...field}>
      {unit ? (
        <div className="capacity-amount">
          <div className="capacity-amount__input">{input}</div>
          <span className="capacity-amount__unit">{unit}</span>
        </div>
      ) : (
        input
      )}
    </FormField>
  );
}

interface VolumePanelProps {
  volume: VolumeDraft;
  /** An agent mounts a volume by its name, so names are unique. */
  otherNames: readonly string[];
  saveLabel: string;
  onSave: (volume: VolumeDraft) => void;
  onDismiss: () => void;
}

/** The panel "Volume: <name>", which adds a persistent volume or changes one of the form. */
export function VolumePanel({
  volume,
  otherNames,
  saveLabel,
  onSave,
  onDismiss,
}: VolumePanelProps) {
  const [draft, setDraft] = useState(volume);
  const [isFromSnapshot, setIsFromSnapshot] = useState(volume.snapshotId !== '');
  const [hasOwnKey, setHasOwnKey] = useState(volume.kmsKeyArn !== '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { type, iops, throughput, snapshotId, encryption, kmsKeyArn } = draft;
  const found = volumeErrors(draft, otherNames);
  const errors = {
    ...found,
    snapshotId: isFromSnapshot && !snapshotId ? SNAPSHOT_ERROR : found.snapshotId,
    kmsKeyArn: hasOwnKey && !kmsKeyArn ? KMS_KEY_ERROR : found.kmsKeyArn,
  };
  const shownErrors = hasSubmitted ? errors : null;

  const change = (changes: Partial<VolumeDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function save(): void {
    setHasSubmitted(true);
    if (!hasError(errors)) onSave({ ...draft, droppedNote: null });
  }

  return (
    <FormPanel
      header={`Volume: ${draft.name}`}
      size="small"
      saveLabel={saveLabel}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Name"
          constraintText={VOLUME_NAME_CONSTRAINT}
          errorText={shownErrors?.name}
        >
          <Input value={draft.name} onChange={({ detail }) => change({ name: detail.value })} />
        </FormField>
        <FormField
          label="Volume type"
          description="Choose the volume type to match your workload requirements for optional performance and cost."
          warningText={draft.droppedNote}
        >
          <Select
            selectedOption={volumeTypeOption(type)}
            options={VOLUME_TYPE_OPTIONS}
            onChange={({ detail }) =>
              setDraft(withPersistentVolumeType(draft, detail.selectedOption.value as VolumeType))
            }
          />
        </FormField>
        <FormField label="Volume source">
          <RadioGroup
            ariaLabel="Volume source"
            value={isFromSnapshot ? 'snapshot' : 'new'}
            items={VOLUME_SOURCES}
            onChange={({ detail }) => {
              setIsFromSnapshot(detail.value === 'snapshot');
              change({ snapshotId: '' });
            }}
          />
        </FormField>
        {isFromSnapshot && (
          <FormField
            label="Snapshot ID"
            description="The EBS snapshot that the volume starts with."
            errorText={shownErrors?.snapshotId}
          >
            <Input
              value={snapshotId}
              placeholder="snap-0123456789abcdef0"
              onChange={({ detail }) => change({ snapshotId: detail.value.trim() })}
            />
          </FormField>
        )}
        <AmountField
          label="Volume size"
          description="Specify the storage capacity for this volume."
          constraintText="Maximum is 65,536 GiB."
          unit="GiB"
          value={draft.size}
          errorText={shownErrors?.size}
          onChange={(size) => change({ size })}
        />
        {(type === 'gp3' || throughput !== '') && (
          <AmountField
            label="Throughput"
            description="Specify how much data transfers to and from this volume per second."
            constraintText="Value must be between 125 - 2,000."
            unit="MiB/s"
            value={throughput}
            errorText={shownErrors?.throughput}
            onChange={(value) => change({ throughput: value, droppedNote: null })}
          />
        )}
        {(takesIops(type) || iops !== '') && (
          <AmountField
            label="IOPS"
            description="Specify input/output operations per second to control volume performance. Higher values enable faster read/write speeds for agents."
            constraintText={volumeIopsConstraint(type)}
            value={iops}
            errorText={shownErrors?.iops}
            onChange={(value) => change({ iops: value, droppedNote: null })}
          />
        )}
        <EncryptionSelect
          value={encryption}
          onChange={(chosen) => {
            // The key has no field without encryption
            if (chosen === 'off') setHasOwnKey(false);
            change({ encryption: chosen, ...(chosen === 'off' ? { kmsKeyArn: '' } : {}) });
          }}
        />
        {(encryption !== 'off' || kmsKeyArn !== '') && (
          <FormField
            label={<OptionalLabel>KMS key</OptionalLabel>}
            description="The data for this volume is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings."
          >
            <Checkbox
              checked={hasOwnKey}
              onChange={({ detail }) => {
                setHasOwnKey(detail.checked);
                change({ kmsKeyArn: '' });
              }}
            >
              Use custom KMS key
            </Checkbox>
          </FormField>
        )}
        {hasOwnKey && (
          <KmsKeyField
            label="AWS KMS key"
            description="Choose a key or enter its ARN."
            value={kmsKeyArn}
            onChange={(value) => change({ kmsKeyArn: value.trim() })}
            errorText={shownErrors?.kmsKeyArn ?? undefined}
          />
        )}
      </SpaceBetween>
    </FormPanel>
  );
}
