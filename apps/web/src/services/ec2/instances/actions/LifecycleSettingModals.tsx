import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';

import { instancesApi } from '../instances-api';
import type { InstanceDetail, InstanceSummary } from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';
import { useEditedValue } from '../../shared/use-edited-value';

interface ActionModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

interface OnOffSetting {
  header: string;
  label: string;
  description: string;
  checkboxLabel: string;
  /** The setting's name in "Successfully updated <name> for <instance>". */
  settingName: string;
  isOn: (instance: InstanceDetail) => boolean;
  save: (instanceId: string, isOn: boolean) => Promise<void>;
}

function OnOffSettingForm({
  setting,
  instance,
  onDismiss,
}: {
  setting: OnOffSetting;
  instance: InstanceDetail;
  onDismiss: () => void;
}) {
  const { value: isOn, setValue: setIsOn, isChanged } = useEditedValue(setting.isOn(instance));
  const save = useSaveSetting(
    (value: boolean) => setting.save(instance.instanceId, value),
    {
      success: `Successfully updated ${setting.settingName} for ${instance.instanceId}`,
      failure: `Failed to update ${setting.settingName}`,
    },
    onDismiss,
  );
  return (
    <InstanceSettingModal
      header={setting.header}
      instanceId={instance.instanceId}
      submitDisabled={!isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(isOn)}
      onDismiss={onDismiss}
    >
      <FormField label={setting.label} description={setting.description}>
        <Checkbox checked={isOn} onChange={({ detail }) => setIsOn(detail.checked)}>
          {setting.checkboxLabel}
        </Checkbox>
      </FormField>
    </InstanceSettingModal>
  );
}

/** A modal with one checkbox, which starts from the instance's details. */
function createOnOffModal(setting: OnOffSetting) {
  return function OnOffSettingModal({ instance, onDismiss }: ActionModalProps) {
    return (
      <InstanceDetailGate
        header={setting.header}
        instanceId={instance.instanceId}
        onDismiss={onDismiss}
      >
        {(detail) => <OnOffSettingForm setting={setting} instance={detail} onDismiss={onDismiss} />}
      </InstanceDetailGate>
    );
  };
}

export const StopProtectionModal = createOnOffModal({
  header: 'Change stop protection',
  label: 'Stop protection',
  description: 'Prevents the instance from being stopped from the console, the CLI or the API.',
  checkboxLabel: 'Enable',
  settingName: 'stop protection',
  isOn: (instance) => instance.stopProtection,
  save: instancesApi.setStopProtection,
});

export const CreditSpecificationModal = createOnOffModal({
  header: 'Change credit specification',
  label: 'Credit specification',
  description:
    'An unlimited instance can burst above its baseline for as long as it needs. Without it, ' +
    'the instance bursts only while it has CPU credits.',
  checkboxLabel: 'Unlimited mode',
  settingName: 'the credit specification',
  isOn: (instance) => instance.cpuCredits === 'unlimited',
  save: (instanceId, isOn) =>
    instancesApi.setCpuCredits(instanceId, isOn ? 'unlimited' : 'standard'),
});

export const AutoRecoveryModal = createOnOffModal({
  header: 'Change auto-recovery behavior',
  label: 'Instance auto-recovery',
  description:
    'Recovers the instance when its system status check fails, if the instance type supports it.',
  checkboxLabel: 'Default (On)',
  settingName: 'auto-recovery behavior',
  isOn: (instance) => instance.autoRecovery !== 'disabled',
  save: (instanceId, isOn) =>
    instancesApi.setMaintenanceOptions(instanceId, { autoRecovery: isOn ? 'default' : 'disabled' }),
});

export const RebootMigrationModal = createOnOffModal({
  header: 'Change instance migration on reboot',
  label: 'Instance reboot migration',
  description:
    'Moves the instance to other hardware during a reboot when a scheduled event asks for it.',
  checkboxLabel: 'Default (On)',
  settingName: 'instance migration on reboot',
  isOn: (instance) => instance.rebootMigration !== 'disabled',
  save: (instanceId, isOn) =>
    instancesApi.setMaintenanceOptions(instanceId, {
      rebootMigration: isOn ? 'default' : 'disabled',
    }),
});
