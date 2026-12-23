import Alert from '@cloudscape-design/components/alert';
import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormModal } from '../components/FormModal';
import { useSubnets } from '../shared/network-queries';
import { IpAddressTypeField } from './IpAddressTypeField';
import type {
  LoadBalancerIpAddressType,
  LoadBalancerSummary,
  SubnetChanges,
} from './load-balancer-types';
import { loadBalancersApi } from './load-balancers-api';
import { useLoadBalancingMutation } from './load-balancers-queries';
import {
  chosenSubnetIds,
  validateZones,
  ZoneSubnetsField,
  type ZoneSubnets,
} from './ZoneSubnetsField';

const MIN_APPLICATION_ZONES = 2;
const IPV4: LoadBalancerIpAddressType = 'ipv4';

interface NetworkSettingsModalProps {
  loadBalancer: LoadBalancerSummary;
  onDismiss: () => void;
}

export function EditSubnetsModal({ loadBalancer, onDismiss }: NetworkSettingsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  // Kept as loaded: an edit sends only what the user changed since then
  const [loadedZones] = useState<ZoneSubnets>(() =>
    Object.fromEntries(
      loadBalancer.availabilityZones.map((zone) => [zone.zoneName, zone.subnetId]),
    ),
  );
  const [zones, setZones] = useState(loadedZones);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const save = useLoadBalancingMutation(
    (changes: SubnetChanges) =>
      loadBalancer.type === 'classic'
        ? loadBalancersApi.changeClassicSubnets(loadBalancer.name, changes)
        : loadBalancersApi.changeSubnets(loadBalancer.name, changes),
    ['load-balancers'],
  );
  const isApplication = loadBalancer.type === 'application';
  const error = validateZones(zones, isApplication ? MIN_APPLICATION_ZONES : 1);
  // A Classic Load Balancer has no IP address type
  const requiresIpv6 = (loadBalancer.ipAddressType ?? IPV4) !== IPV4;

  return (
    <FormModal
      header="Edit subnets"
      size="large"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={() => {
        setHasSubmitted(true);
        if (error) return;
        const subnetIds = chosenSubnetIds(zones);
        const loadedIds = chosenSubnetIds(loadedZones);
        save.mutate(
          {
            addedSubnetIds: subnetIds.filter((id) => !loadedIds.includes(id)),
            removedSubnetIds: loadedIds.filter((id) => !subnetIds.includes(id)),
          },
          {
            onSuccess: () => {
              notify({ type: 'success', content: 'Successfully updated subnets.' });
              onDismiss();
            },
            onError: (failure) => reportError(failure, 'Failed to update subnets'),
          },
        );
      }}
    >
      <ZoneSubnetsField
        description={
          isApplication
            ? 'Select at least two Availability Zones and a subnet for each zone.'
            : 'Select one or more Availability Zones and a subnet for each zone.'
        }
        vpcId={loadBalancer.vpcId}
        zones={zones}
        onChange={setZones}
        requiresIpv6={requiresIpv6}
        lockedZones={
          // AWS refuses this; the emulator would let a Gateway Load Balancer lose a zone
          loadBalancer.type === 'gateway'
            ? {
                names: loadBalancer.availabilityZones.map((zone) => zone.zoneName),
                reason: "A Gateway Load Balancer's subnets can't be removed or replaced.",
              }
            : undefined
        }
        errorText={hasSubmitted ? error : undefined}
      />
    </FormModal>
  );
}

export function EditIpAddressTypeModal({ loadBalancer, onDismiss }: NetworkSettingsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const subnets = useSubnets(loadBalancer.vpcId ?? undefined);
  const [value, setValue] = useState(
    (loadBalancer.ipAddressType ?? IPV4) as LoadBalancerIpAddressType,
  );
  const save = useLoadBalancingMutation(
    (type: LoadBalancerIpAddressType) => loadBalancersApi.setIpAddressType(loadBalancer.name, type),
    ['load-balancers'],
  );
  const ipv4OnlySubnets = loadBalancer.availabilityZones
    .map((zone) => zone.subnetId)
    .filter(
      (subnetId) =>
        !subnets.data?.some((subnet) => subnet.subnetId === subnetId && subnet.ipv6CidrBlock),
    );

  return (
    <FormModal
      header="Edit IP address type"
      saving={save.isPending}
      onDismiss={onDismiss}
      onSave={() =>
        save.mutate(value, {
          onSuccess: () => {
            notify({ type: 'success', content: 'Successfully updated IP address type.' });
            onDismiss();
          },
          onError: (error) => reportError(error, 'Failed to update IP address type'),
        })
      }
    >
      {subnets.isPending && <LoadingState text="Loading subnets" />}
      {subnets.error && (
        <Alert type="error" header="Failed to load the subnets">
          {subnets.error.message}
        </Alert>
      )}
      {subnets.data && (
        <IpAddressTypeField
          description="The subnets of the load balancer must include the selected IP address types."
          type={loadBalancer.type}
          scheme={loadBalancer.scheme}
          value={value}
          onChange={setValue}
          dualstackDisabledReason={
            ipv4OnlySubnets.length > 0
              ? `These subnets have no IPv6 CIDR block: ${ipv4OnlySubnets.join(', ')}.`
              : undefined
          }
        />
      )}
    </FormModal>
  );
}
