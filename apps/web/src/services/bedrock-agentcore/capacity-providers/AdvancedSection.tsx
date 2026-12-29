import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { ec2Paths } from '../../ec2/ec2-paths';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { DurationField } from '../components/DurationField';
import { OptionalLabel } from '../components/OptionalLabel';
import { AdditionalSettings } from './AdditionalSettings';
import {
  type CapacityFormErrors,
  type CapacitySectionProps,
  hasError,
  hasNestedVirtualization,
  type LaunchDraft,
  MAX_LIFECYCLE_SECONDS,
  withNestedVirtualization,
} from './capacity-form';
import { RESERVATION_PREFERENCE_LABELS } from './capacity-format';
import type { ReservationPreference } from './capacity-types';
import { useCapacityReservationOptions, useKeyPairOptions } from './launch-options';
import { SuggestField } from '../components/SuggestField';

const PREFERENCE_DESCRIPTIONS: Record<ReservationPreference, string> = {
  none: 'Instances run in on-demand capacity and do not use capacity reservations.',
  open: 'Instances can run in any open capacity reservation with matching attributes.',
  'capacity-reservations-only':
    "Instances only run in capacity reservations. If capacity isn't available, the instance fails to launch.",
};

const PREFERENCE_ITEMS = (Object.keys(PREFERENCE_DESCRIPTIONS) as ReservationPreference[]).map(
  (preference) => ({
    value: preference as string,
    label: RESERVATION_PREFERENCE_LABELS[preference],
    description: PREFERENCE_DESCRIPTIONS[preference],
  }),
);

/** A capacity provider that is duplicated can have no preference. */
const NO_PREFERENCE = {
  value: '',
  label: 'Service default',
  description: 'No preference is sent.',
};

function ReservationFields({ values, onChange, errors }: CapacitySectionProps) {
  const reservations = useCapacityReservationOptions();
  const { launch } = values;
  const { reservationPreference, reservationId, reservationGroupArn } = launch;
  const [startsWithoutPreference] = useState(reservationPreference === '');
  const canHaveTarget = reservationPreference !== 'none' && reservationPreference !== 'open';
  const hasTarget = Boolean(reservationId || reservationGroupArn);
  const update = (changes: Partial<LaunchDraft>) => onChange({ launch: { ...launch, ...changes } });

  return (
    <SpaceBetween size="m">
      <FormField
        label="Capacity reservation preference"
        description="Define how your instances access compute capacity."
        errorText={errors?.launch.reservationPreference}
      >
        <RadioGroup
          ariaLabel="Capacity reservation preference"
          value={reservationPreference}
          items={startsWithoutPreference ? [NO_PREFERENCE, ...PREFERENCE_ITEMS] : PREFERENCE_ITEMS}
          onChange={({ detail }) => {
            const chosen = detail.value as LaunchDraft['reservationPreference'];
            // The fields of a reservation go with the choice that uses one
            const usesNone = chosen === 'none' || chosen === 'open';
            update({
              reservationPreference: chosen,
              ...(usesNone ? { reservationId: '', reservationGroupArn: '' } : {}),
            });
          }}
        />
      </FormField>
      {(canHaveTarget || hasTarget) && (
        <SuggestField
          label="Capacity Reservation ID"
          isOptional
          description="The reservation that the instances run in."
          placeholder="Choose a reservation or enter its ID"
          value={reservationId}
          query={reservations}
          errorText={errors?.launch.reservationId}
          onChange={(value) => update({ reservationId: value.trim() })}
        />
      )}
      {(canHaveTarget || hasTarget) && (
        <FormField
          label={<OptionalLabel>Resource group ARN</OptionalLabel>}
          description="A group of Capacity Reservations, in place of one reservation."
          errorText={errors?.launch.reservationGroupArn}
        >
          <Input
            value={reservationGroupArn}
            placeholder="arn:aws:resource-groups:<region>:<account id>:group/<name>"
            onChange={({ detail }) => update({ reservationGroupArn: detail.value.trim() })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function SshKeyFields({ values, onChange, errors }: CapacitySectionProps) {
  const keyPairs = useKeyPairOptions();
  const { launch } = values;
  // An emptied field stays until the switch is turned off
  const [isSwitchedOn, setIsSwitchedOn] = useState(false);
  const usesKey = isSwitchedOn || launch.keyPairName !== '';
  const update = (keyPairName: string) => onChange({ launch: { ...launch, keyPairName } });
  return (
    <SpaceBetween size="s">
      <FormField
        label={<OptionalLabel>SSH key</OptionalLabel>}
        description={
          <>
            Use an SSH key to enable remote access to your instances. Choose an existing key or{' '}
            <Link external variant="primary" fontSize="inherit" href={ec2Paths.createKeyPair}>
              create new
            </Link>
            .
          </>
        }
      >
        <Toggle
          checked={usesKey}
          onChange={({ detail }) => {
            setIsSwitchedOn(detail.checked);
            if (!detail.checked) update('');
          }}
        >
          Use SSH key
        </Toggle>
      </FormField>
      {usesKey && (
        <SuggestField
          label="Key pair name"
          placeholder="Choose a key pair or enter its name"
          value={launch.keyPairName}
          query={keyPairs}
          errorText={errors?.launch.keyPairName}
          onChange={update}
        />
      )}
    </SpaceBetween>
  );
}

function LifecycleFields({ values, onChange, errors }: CapacitySectionProps) {
  return (
    <SpaceBetween size="m">
      <SpaceBetween size="xxs">
        <Header variant="h3">Instance lifecycle</Header>
        <Box variant="small" color="text-body-secondary">
          Control how long your instances stay active and when they're automatically terminated.
        </Box>
      </SpaceBetween>
      <DurationField
        label="Idle instance timeout"
        description="Specify the duration of inactivity after which an instance is automatically stopped."
        value={values.idleInstanceTimeout}
        maxSeconds={MAX_LIFECYCLE_SECONDS}
        constraintText={(maximum) => `Enter a valid duration up to ${maximum}.`}
        errorText={errors?.idleInstanceTimeout}
        onChange={(idleInstanceTimeout) => onChange({ idleInstanceTimeout })}
      />
      <DurationField
        label="Instance max lifetime"
        description="Specify the maximum duration for an instance before it is permanently terminated."
        value={values.maxLifetime}
        maxSeconds={MAX_LIFECYCLE_SECONDS}
        constraintText={(maximum) => `Enter a valid duration up to ${maximum}.`}
        errorText={errors?.maxLifetime}
        onChange={(maxLifetime) => onChange({ maxLifetime })}
      />
    </SpaceBetween>
  );
}

/** Whether a message is in this section. The instance profile is in "Service access". */
function hasAdvancedErrors(errors: CapacityFormErrors): boolean {
  const { launch, rootVolumeFreeSpace, idleInstanceTimeout, maxLifetime, rootVolume } = errors;
  return hasError([
    { ...launch, instanceProfileArn: null },
    rootVolumeFreeSpace,
    idleInstanceTimeout,
    maxLifetime,
    rootVolume,
  ]);
}

/** "Advanced configurations": how and for how long the instances run. */
export function AdvancedSection(props: CapacitySectionProps) {
  const { values, onChange, errors } = props;
  return (
    <CollapsibleSection
      header="Advanced configurations"
      description="Configure capacity reservation, SSH key, and the lifecycle of the instances."
      hasError={errors !== null && hasAdvancedErrors(errors)}
    >
      <SpaceBetween size="l">
        <ReservationFields {...props} />
        <SshKeyFields {...props} />
        <FormField
          label={<OptionalLabel>Nested virtualization</OptionalLabel>}
          description="Allow your instances to run hypervisors such as KVM."
        >
          <Toggle
            checked={hasNestedVirtualization(values)}
            onChange={({ detail }) =>
              onChange({
                otherLaunchSettings: withNestedVirtualization(
                  values.otherLaunchSettings,
                  detail.checked,
                ),
              })
            }
          >
            Enable nested virtualization
          </Toggle>
        </FormField>
        <FormField
          label="Free disk space"
          description="Specify the disk space guaranteed to be available to your agents on each instance. The operating system is stored separately and doesn't count against this amount."
          constraintText="Minimum is 2 GiB, maximum is 65,000 GiB. Defaults to 8 GiB."
          errorText={errors?.rootVolumeFreeSpace}
        >
          <Input
            value={values.rootVolumeFreeSpace}
            placeholder="8"
            inputMode="numeric"
            onChange={({ detail }) => onChange({ rootVolumeFreeSpace: detail.value.trim() })}
          />
        </FormField>
        <LifecycleFields {...props} />
        <AdditionalSettings {...props} />
      </SpaceBetween>
    </CollapsibleSection>
  );
}
