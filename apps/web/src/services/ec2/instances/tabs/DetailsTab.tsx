import SpaceBetween from '@cloudscape-design/components/space-between';

import { preferenceLabel } from '../../capacity-reservations/capacity-reservation-rules';
import { CapacityReservationLink } from '../../capacity-reservations/CapacityReservationLink';
import { DedicatedHostLink } from '../../dedicated-hosts/DedicatedHostLink';
import { formatDetailDateWithAge, formatValue } from '../../ec2-format';
import { formatEnabled } from '../instance-format';
import type { InstanceDetail } from '../instances-types';
import { answeredDnsRecords, InstanceSummaryPairs } from './InstanceSummaryPairs';
import { copyable, DetailPairs, DetailSection } from './tab-parts';

interface DetailsTabProps {
  instance: InstanceDetail;
  /** The split panel shows the summary in this tab; the details page shows it above the tabs. */
  includeSummary?: boolean;
}

/** "Default" is on, for the types that support it. */
function formatMaintenanceSetting(setting: string | null, defaultText: string): string {
  if (setting === 'default') return defaultText;
  return setting === 'disabled' ? 'Disabled' : formatValue(setting);
}

export function DetailsTab({ instance, includeSummary = false }: DetailsTabProps) {
  return (
    <SpaceBetween size="l">
      {includeSummary && (
        <DetailSection title="Instance summary" info>
          <InstanceSummaryPairs instance={instance} />
        </DetailSection>
      )}
      <DetailSection title="Instance details" info>
        <DetailPairs
          items={[
            { label: 'AMI ID', value: copyable('AMI ID', instance.imageId) },
            { label: 'Monitoring', value: formatValue(instance.monitoring) },
            { label: 'Platform details', value: formatValue(instance.platformDetails) },
            { label: 'AMI name', value: formatValue(instance.imageName) },
            {
              label: 'Termination protection',
              value: formatEnabled(instance.terminationProtection),
            },
            { label: 'Stop protection', value: formatEnabled(instance.stopProtection) },
            { label: 'Launch time', value: formatDetailDateWithAge(instance.launchTime) },
            { label: 'AMI location', value: formatValue(instance.imageLocation) },
            {
              label: 'Instance reboot migration',
              value: formatMaintenanceSetting(instance.rebootMigration, 'Default (On)'),
            },
            {
              label: 'Instance auto-recovery',
              value: formatMaintenanceSetting(instance.autoRecovery, 'Default'),
            },
            { label: 'Lifecycle', value: instance.lifecycle },
            {
              label: 'Stop-hibernate behavior',
              value: formatEnabled(instance.hibernationConfigured),
            },
            { label: 'AMI Launch index', value: formatValue(instance.amiLaunchIndex) },
            { label: 'Key pair assigned at launch', value: formatValue(instance.keyName) },
            {
              label: 'State transition reason',
              value: formatValue(instance.stateTransitionReason),
            },
            { label: 'Credit specification', value: formatValue(instance.cpuCredits) },
            { label: 'State transition message', value: formatValue(instance.stateReasonMessage) },
            { label: 'Usage operation', value: formatValue(instance.usageOperation) },
            { label: 'Kernel ID', value: formatValue(instance.kernelId) },
            { label: 'RAM disk ID', value: formatValue(instance.ramdiskId) },
            { label: 'Owner', value: copyable('Owner', instance.ownerId) },
            { label: 'Enclaves Support', value: formatEnabled(instance.enclaveEnabled) },
            { label: 'Boot mode', value: formatValue(instance.bootMode) },
            {
              label: 'Current instance boot mode',
              value: formatValue(instance.currentInstanceBootMode),
            },
            {
              label: 'Allow tags in instance metadata',
              value: formatEnabled(instance.metadataOptions?.instanceMetadataTags === 'enabled'),
            },
            {
              label: 'Use RBN as guest OS hostname',
              value: formatEnabled(instance.hostnameType === 'resource-name'),
            },
            {
              label: 'Answer RBN DNS hostname IPv4',
              value: formatEnabled(answeredDnsRecords(instance).includes('IPv4')),
            },
          ]}
        />
      </DetailSection>
      <DetailSection title="Host and placement group" info>
        <DetailPairs
          items={[
            { label: 'Host ID', value: <DedicatedHostLink id={instance.hostId} /> },
            { label: 'Affinity', value: formatValue(instance.affinity) },
            { label: 'Placement group', value: formatValue(instance.placementGroupName) },
            {
              label: 'Host resource group name',
              value: formatValue(instance.hostResourceGroupName),
            },
            { label: 'Tenancy', value: formatValue(instance.tenancy) },
            { label: 'Placement group ID', value: formatValue(instance.placementGroupId) },
            { label: 'Virtualization type', value: formatValue(instance.virtualizationType) },
            { label: 'Reservation', value: copyable('Reservation', instance.reservationId) },
            { label: 'Partition number', value: formatValue(instance.partitionNumber) },
            { label: 'Number of vCPUs', value: formatValue(instance.vcpus) },
          ]}
        />
      </DetailSection>
      <DetailSection title="Capacity reservation" info>
        <DetailPairs
          items={[
            {
              label: 'Capacity Reservation ID',
              value: <CapacityReservationLink id={instance.capacityReservationId} />,
            },
            {
              label: 'Capacity Reservation setting',
              value: instance.capacityReservationTargetId ? (
                <CapacityReservationLink id={instance.capacityReservationTargetId} />
              ) : (
                preferenceLabel(instance.capacityReservationPreference)
              ),
            },
          ]}
        />
      </DetailSection>
    </SpaceBetween>
  );
}
