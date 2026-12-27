import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { OptionalLabel } from '../components/OptionalLabel';
import {
  type CapacityFormErrors,
  type CapacityFormValues,
  type LaunchDraft,
  type VolumeDraft,
  withVolumeType,
} from './capacity-form';
import {
  MONITORING_LABELS,
  RESERVATION_PREFERENCE_LABELS,
  VOLUME_TYPE_OPTIONS,
} from './capacity-format';
import type { VolumeType } from './capacity-types';
import {
  type LaunchOptionsQuery,
  useCapacityReservationOptions,
  useInstanceProfileOptions,
  useKeyPairOptions,
} from './launch-options';
import { VolumeSettingsFields } from './VolumeSettingsFields';

interface AdditionalSettingsProps {
  values: CapacityFormValues;
  onChange: (changes: Partial<CapacityFormValues>) => void;
  /** Shown once the form was submitted. */
  errors: CapacityFormErrors | null;
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
}

const SERVICE_DEFAULT = { value: '', label: 'Service default' };

function toOptions(labels: Record<string, string>) {
  return [SERVICE_DEFAULT, ...Object.entries(labels).map(([value, label]) => ({ value, label }))];
}

const MONITORING_OPTIONS = toOptions(MONITORING_LABELS);
const PREFERENCE_OPTIONS = toOptions(RESERVATION_PREFERENCE_LABELS);

function SettingGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <SpaceBetween size="s">
        <Box variant="h3">{title}</Box>
        {children}
      </SpaceBetween>
    </div>
  );
}

interface ChoiceFieldProps {
  label: string;
  constraintText?: string;
  errorText?: string | null;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

function ChoiceField({
  label,
  constraintText,
  errorText,
  value,
  options,
  onChange,
}: ChoiceFieldProps) {
  return (
    <FormField label={label} constraintText={constraintText} errorText={errorText}>
      <Select
        selectedOption={options.find((option) => option.value === value) ?? { value }}
        options={options}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

interface SuggestFieldProps {
  label: string;
  description: string;
  placeholder: string;
  value: string;
  query: LaunchOptionsQuery;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}

/** The EC2 resources to choose from. A typed value works too, also when the list can't load. */
function SuggestField({
  label,
  description,
  placeholder,
  value,
  query,
  errorText,
  onChange,
}: SuggestFieldProps) {
  return (
    <FormField
      label={<OptionalLabel>{label}</OptionalLabel>}
      description={description}
      errorText={errorText}
    >
      <Autosuggest
        value={value}
        options={query.data ?? []}
        statusType={query.isPending ? 'loading' : query.isError ? 'error' : 'finished'}
        loadingText="Loading"
        errorText={query.error ? `The list could not be loaded: ${query.error.message}` : undefined}
        empty="Nothing found"
        enteredTextLabel={(text) => `Use: "${text}"`}
        placeholder={placeholder}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

function LaunchFields({ values, onChange, errors }: AdditionalSettingsProps) {
  const keyPairs = useKeyPairOptions();
  const instanceProfiles = useInstanceProfileOptions();
  const reservations = useCapacityReservationOptions();
  const { launch } = values;

  function update(changes: Partial<LaunchDraft>): void {
    onChange({ launch: { ...launch, ...changes } });
  }

  return (
    <SpaceBetween size="l">
      <SettingGroup title="Launch settings">
        <ChoiceField
          label="Monitoring"
          value={launch.monitoring}
          options={MONITORING_OPTIONS}
          onChange={(monitoring) => update({ monitoring: monitoring as LaunchDraft['monitoring'] })}
        />
        <SuggestField
          label="SSH key pair"
          description="The EC2 key pair for SSH connections to the instances."
          placeholder="Choose a key pair or enter its name"
          value={launch.keyPairName}
          query={keyPairs}
          errorText={errors?.launch.keyPairName}
          onChange={(keyPairName) => update({ keyPairName })}
        />
        <SuggestField
          label="IAM instance profile"
          description="Replaces the default profile of the instances."
          placeholder="Choose an instance profile or enter its ARN"
          value={launch.instanceProfileArn}
          query={instanceProfiles}
          errorText={errors?.launch.instanceProfileArn}
          onChange={(value) => update({ instanceProfileArn: value.trim() })}
        />
      </SettingGroup>
      <SettingGroup title="Capacity Reservation">
        <ChoiceField
          label="Preference"
          constraintText="Open and None are possible only without a reservation or resource group."
          errorText={errors?.launch.reservationPreference}
          value={launch.reservationPreference}
          options={PREFERENCE_OPTIONS}
          onChange={(preference) =>
            update({ reservationPreference: preference as LaunchDraft['reservationPreference'] })
          }
        />
        <SuggestField
          label="Capacity Reservation ID"
          description="The reservation that the instances run in."
          placeholder="Choose a reservation or enter its ID"
          value={launch.reservationId}
          query={reservations}
          errorText={errors?.launch.reservationId}
          onChange={(value) => update({ reservationId: value.trim() })}
        />
        <FormField
          label={<OptionalLabel>Resource group ARN</OptionalLabel>}
          description="A group of Capacity Reservations, in place of one reservation."
          errorText={errors?.launch.reservationGroupArn}
        >
          <Input
            value={launch.reservationGroupArn}
            placeholder="arn:aws:resource-groups:<region>:<account id>:group/<name>"
            onChange={({ detail }) => update({ reservationGroupArn: detail.value.trim() })}
          />
        </FormField>
      </SettingGroup>
    </SpaceBetween>
  );
}

function RootVolumeFields({ values, onChange, errors }: AdditionalSettingsProps) {
  const { rootVolume } = values;
  return (
    <SettingGroup title="Root volume">
      <FormField label="Volume type" warningText={rootVolume.droppedNote}>
        <Select
          selectedOption={{ value: rootVolume.type, label: rootVolume.type }}
          options={VOLUME_TYPE_OPTIONS}
          onChange={({ detail }) =>
            onChange({
              rootVolume: withVolumeType(rootVolume, detail.selectedOption.value as VolumeType),
            })
          }
        />
      </FormField>
      <VolumeSettingsFields
        settings={rootVolume}
        onChange={(changes) => onChange({ rootVolume: { ...rootVolume, ...changes } })}
        errors={errors?.rootVolume}
      />
    </SettingGroup>
  );
}

function PersistentVolumeFields({
  volume,
  position,
  onChange,
  errors,
}: {
  volume: VolumeDraft;
  position: number;
  onChange: (changes: Partial<VolumeDraft>) => void;
  errors: CapacityFormErrors['volumeSettings'][number] | undefined;
}) {
  return (
    <SettingGroup title={`Volume ${volume.name || position}`}>
      <VolumeSettingsFields settings={volume} onChange={onChange} errors={errors} />
      <FormField
        label={<OptionalLabel>Snapshot ID</OptionalLabel>}
        description="The volume starts with the data of this EBS snapshot."
        errorText={errors?.snapshotId}
      >
        <Input
          value={volume.snapshotId}
          placeholder="snap-0123456789abcdef0"
          onChange={({ detail }) => onChange({ snapshotId: detail.value.trim() })}
        />
      </FormField>
    </SettingGroup>
  );
}

/** Built without a capture: what the service has a default for. */
export function AdditionalSettings(props: AdditionalSettingsProps) {
  const { values, onChange, errors, isExpanded, onExpandedChange } = props;
  const { volumes } = values;

  return (
    <ExpandableSection
      variant="container"
      headerText="Additional settings"
      headerDescription="Monitoring, SSH key pair, instance profile, Capacity Reservation, and the performance and encryption of the volumes. The emulator keeps them, but no instance uses them."
      expanded={isExpanded}
      onChange={({ detail }) => onExpandedChange(detail.expanded)}
    >
      <SpaceBetween size="l">
        <LaunchFields {...props} />
        <RootVolumeFields {...props} />
        {volumes.map((volume, index) => (
          <PersistentVolumeFields
            // Rows have no ID, and their names change while they are typed
            key={index}
            volume={volume}
            position={index + 1}
            errors={errors?.volumeSettings[index]}
            onChange={(changes) =>
              onChange({
                volumes: volumes.map((other, otherIndex) =>
                  otherIndex === index ? { ...other, ...changes } : other,
                ),
              })
            }
          />
        ))}
      </SpaceBetween>
    </ExpandableSection>
  );
}
