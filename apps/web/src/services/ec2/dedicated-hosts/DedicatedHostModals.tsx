import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useCallback, useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { InstanceTypeSelect } from '../components/InstanceTypeSelect';
import { ActionModal } from '../network-interfaces/ActionModal';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { hostTypesOfFamily, supportsHosts, supportsMultipleTypes } from './dedicated-host-rules';
import type { DedicatedHost, ModifyHostInput } from './dedicated-host-types';
import { dedicatedHostsApi } from './dedicated-hosts-api';
import { useDedicatedHostChange } from './dedicated-hosts-queries';
import { HostOptionFields } from './HostOptionFields';

interface HostModalProps {
  host: DedicatedHost;
  onDismiss: () => void;
}

/** "Modify host"; only what changed is sent, and the family stays what it is. */
export function ModifyHostModal({ host, onDismiss }: HostModalProps) {
  const { notify } = useNotifications();
  const instanceTypes = useInstanceTypes();
  const [options, setOptions] = useState({
    autoPlacement: host.autoPlacement,
    hostRecovery: host.hostRecovery,
    hostMaintenance: host.hostMaintenance,
  });
  const [takesFamily, setTakesFamily] = useState(host.instanceType === null);
  const [instanceType, setInstanceType] = useState(host.instanceType);
  const change = useDedicatedHostChange((input: ModifyHostInput) =>
    dedicatedHostsApi.modify(host.hostId, input),
  );
  const { instanceFamily } = host;
  const familyTypes = hostTypesOfFamily(instanceTypes.data?.instanceTypes ?? [], instanceFamily);
  const allowsFamily = takesFamily || supportsMultipleTypes(familyTypes);
  const isOffered = useCallback(
    (type: InstanceTypeSummary) => type.family === instanceFamily && supportsHosts(type),
    [instanceFamily],
  );

  const input: ModifyHostInput = {
    ...(options.autoPlacement !== host.autoPlacement && { autoPlacement: options.autoPlacement }),
    ...(options.hostRecovery !== host.hostRecovery && { hostRecovery: options.hostRecovery }),
    ...(options.hostMaintenance !== host.hostMaintenance && {
      hostMaintenance: options.hostMaintenance,
    }),
    ...(takesFamily && host.instanceType !== null && instanceFamily !== null && { instanceFamily }),
    ...(!takesFamily &&
      instanceType !== null &&
      instanceType !== host.instanceType && { instanceType }),
  };

  return (
    <ActionModal
      header="Modify host"
      confirmLabel="Save"
      loading={change.isPending}
      error={change.error}
      confirmDisabled={Object.keys(input).length === 0 || (!takesFamily && !instanceType)}
      onConfirm={() =>
        change.mutate(input, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully modified Dedicated Host ${host.hostId}`,
            });
            onDismiss();
          },
        })
      }
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Host ID">
          <Box>{host.hostId}</Box>
        </FormField>
        <HostOptionFields value={options} onChange={setOptions} />
        <FormField
          label="Support multiple instance types"
          description="Launch different instance types from the same instance family on the Dedicated Host."
          constraintText={
            instanceTypes.isSuccess && !allowsFamily
              ? 'Not supported for the instance family of the host.'
              : undefined
          }
        >
          <Checkbox
            checked={takesFamily}
            disabled={!allowsFamily}
            onChange={({ detail }) => setTakesFamily(detail.checked)}
          >
            Enable
          </Checkbox>
        </FormField>
        {!takesFamily && (
          <FormField
            label="Instance type"
            description="The instance type that can be launched onto the Dedicated Host."
            controlId="modify-host-instance-type"
          >
            <InstanceTypeSelect
              controlId="modify-host-instance-type"
              selectedType={instanceType}
              isOffered={isOffered}
              onChange={setInstanceType}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ActionModal>
  );
}

export function ReleaseHostModal({ host, onDismiss }: HostModalProps) {
  const { notify } = useNotifications();
  const release = useDedicatedHostChange(() => dedicatedHostsApi.release(host.hostId));

  return (
    <ActionModal
      header="Release host"
      confirmLabel="Release"
      loading={release.isPending}
      error={release.error}
      onConfirm={() =>
        release.mutate(undefined, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: `Successfully released Dedicated Host ${host.hostId}`,
            });
            onDismiss();
          },
        })
      }
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Are you sure that you want to release the Dedicated Host <b>{host.hostId}</b>? You cannot
        launch instances onto it afterwards. The released host stays in the list.
      </Box>
    </ActionModal>
  );
}
