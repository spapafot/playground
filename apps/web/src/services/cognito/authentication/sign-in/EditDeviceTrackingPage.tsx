import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import { DEVICE_TRACKING_LABELS, deviceTrackingMode } from '../authentication-format';
import type { DeviceTrackingMode } from '../authentication-types';
import { PoolSettingsContent } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';

const MODE_DESCRIPTIONS: Record<DeviceTrackingMode, string> = {
  off: 'Cognito does not store the devices that users sign in with.',
  always: 'Cognito remembers every device that a user signs in with.',
  'opt-in': 'Cognito remembers a device when the user chooses to.',
};

const MODES: readonly DeviceTrackingMode[] = ['off', 'always', 'opt-in'];

function DeviceTrackingForm({ pool }: { pool: UserPoolDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signIn');
  const [mode, setMode] = useState<DeviceTrackingMode>(deviceTrackingMode(pool));
  const { submit, isSaving } = useSettingsSave(authenticationApi.setDeviceTracking, {
    poolId: pool.id,
    returnPath,
    successMessage: `Device tracking for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update device tracking',
  });

  return (
    <SettingsForm
      title="Edit device tracking"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      onSubmit={() =>
        submit({
          mode,
          // Not on the form: the pool's current value is kept
          challengeRequiredOnNewDevice:
            pool.deviceConfiguration?.challengeRequiredOnNewDevice ?? false,
        })
      }
    >
      <Container header={<Header variant="h2">Device tracking</Header>}>
        <FormField label="Remember user devices">
          <RadioGroup
            ariaLabel="Remember user devices"
            value={mode}
            onChange={({ detail }) => setMode(detail.value as DeviceTrackingMode)}
            items={MODES.map((value) => ({
              value,
              label: DEVICE_TRACKING_LABELS[value],
              description: MODE_DESCRIPTIONS[value],
            }))}
          />
        </FormField>
      </Container>
    </SettingsForm>
  );
}

export function EditDeviceTrackingPage() {
  const { poolId = '' } = useParams();
  return (
    <PoolSettingsContent poolId={poolId}>
      {(pool) => <DeviceTrackingForm pool={pool} />}
    </PoolSettingsContent>
  );
}
