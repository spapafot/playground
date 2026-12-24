import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { CapacityReservationSelect } from '../../capacity-reservations/CapacityReservationSelect';
import type { Ec2QueryArea } from '../../ec2-query-keys';
import { instancesApi } from '../instances-api';
import type {
  CapacityReservationSettingInput,
  InstanceDetail,
  InstanceSummary,
} from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

const HEADER = 'Modify Capacity Reservation settings';
const AREAS: readonly Ec2QueryArea[] = ['instances', 'capacity-reservations'];
const TARGET = 'target';
const CHOICES = [
  {
    value: 'open',
    label: 'Open',
    description: 'Runs in any open Capacity Reservation that matches, or else On-Demand.',
  },
  { value: 'none', label: 'None', description: 'Never runs in a Capacity Reservation.' },
  {
    value: TARGET,
    label: 'Specify Capacity Reservation',
    description: 'Runs in the reservation you select.',
  },
];

interface FormProps {
  instance: InstanceDetail;
  onDismiss: () => void;
}

function CapacityReservationSettingsForm({ instance, onDismiss }: FormProps) {
  const { instanceId } = instance;
  const [currentTarget] = useState(instance.capacityReservationTargetId);
  // A setting that is not one of the choices leaves them all open, so nothing replaces it unseen
  const [currentChoice] = useState(
    currentTarget ? TARGET : (instance.capacityReservationPreference ?? ''),
  );
  const [choice, setChoice] = useState(currentChoice);
  const isKnownSetting = CHOICES.some((option) => option.value === currentChoice);
  const [targetId, setTargetId] = useState(currentTarget);
  const save = useSaveSetting(
    (setting: CapacityReservationSettingInput) =>
      instancesApi.setCapacityReservation(instanceId, setting),
    {
      success: `Successfully modified the Capacity Reservation settings of ${instanceId}`,
      failure: 'Failed to modify the Capacity Reservation settings',
    },
    onDismiss,
    AREAS,
  );

  let setting: CapacityReservationSettingInput | null = null;
  if (choice === 'open' || choice === 'none') setting = { preference: choice };
  else if (choice === TARGET && targetId) setting = { capacityReservationId: targetId };

  const isChanged = choice !== currentChoice || (choice === TARGET && targetId !== currentTarget);

  return (
    <InstanceSettingModal
      header={HEADER}
      instanceId={instanceId}
      submitDisabled={setting === null || !isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => {
        if (setting) save.submit(setting);
      }}
      onDismiss={onDismiss}
    >
      <FormField
        label="Capacity Reservation setting"
        description={
          isKnownSetting
            ? undefined
            : `The current setting is ${currentChoice || 'a group of Capacity Reservations'}. A choice here replaces it.`
        }
      >
        <RadioGroup
          value={choice}
          items={CHOICES}
          onChange={({ detail }) => setChoice(detail.value)}
        />
      </FormField>
      {choice === TARGET && (
        <CapacityReservationSelect
          controlId="instance-capacity-reservation"
          needs={{
            kind: 'on-demand',
            instanceType: instance.instanceType,
            platform: instance.platformDetails,
            availabilityZone: instance.availabilityZone,
            tenancy: instance.tenancy,
          }}
          selectedId={targetId}
          onChange={setTargetId}
        />
      )}
    </InstanceSettingModal>
  );
}

/** "Modify Capacity Reservation settings" of a stopped instance. */
export function CapacityReservationSettingsModal({
  instance,
  onDismiss,
}: {
  instance: InstanceSummary;
  onDismiss: () => void;
}) {
  return (
    <InstanceDetailGate header={HEADER} instanceId={instance.instanceId} onDismiss={onDismiss}>
      {(detail) => <CapacityReservationSettingsForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}
