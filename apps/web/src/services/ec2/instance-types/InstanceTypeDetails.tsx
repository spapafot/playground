import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { formatValue, MISSING_VALUE } from '../ec2-format';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { formatStorage } from './instance-type-columns';

const DETAIL_COLUMNS = 3;

function pair(label: string, value: string | number | boolean | null | undefined) {
  return { label, value: formatValue(value) };
}

/** "750 Mbps / 4750 Mbps": a baseline and a maximum of the EBS limits. */
function range(baseline: number | null, maximum: number | null, unit: string): string {
  if (baseline === null && maximum === null) return MISSING_VALUE;
  return `${formatValue(baseline)} / ${formatValue(maximum)} ${unit}`;
}

/** The split panel of the selected type: the catalog attributes grouped by topic (convention). */
export function InstanceTypeDetails({ type }: { type: InstanceTypeSummary }) {
  const { details, onDemandPricing: pricing } = type;
  return (
    <SpaceBetween size="m">
      {type.source === 'emulator' && (
        <Box color="text-status-inactive">
          The console export has no row for this type, so its values come from the emulator and it
          has no prices.
        </Box>
      )}
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          {
            type: 'group',
            title: 'Details',
            items: [
              pair('Instance type', type.instanceType),
              pair('Family', type.family),
              pair('Size', type.size),
              pair('Free tier eligible', type.freeTierEligible),
              pair('Current generation', type.currentGeneration),
              pair('Hypervisor', details.hypervisor),
              pair('Bare metal', details.bareMetal),
              pair('Availability zones', type.availabilityZones.join(', ')),
            ],
          },
          {
            type: 'group',
            title: 'Compute',
            items: [
              pair('vCPUs', type.vcpus),
              pair('Architecture', type.architecture),
              pair('Cores', details.cores),
              pair('Valid cores', details.validCores),
              pair('Threads per core', details.threadsPerCore),
              pair('Valid threads per core', details.validThreadsPerCore),
              pair('Sustained clock speed (GHz)', details.sustainedClockSpeedGhz),
              pair('Memory (GiB)', type.memoryGiB),
              pair('GPUs', details.gpus),
              pair('FPGAs', details.fpgas),
            ],
          },
          {
            type: 'group',
            title: 'Networking',
            items: [
              pair('Network performance', type.networkPerformance),
              pair('Maximum network interfaces', details.maximumNetworkInterfaces),
              pair('IPv4 addresses per interface', details.ipv4AddressesPerInterface),
              pair('IPv6 addresses per interface', details.ipv6AddressesPerInterface),
              pair('IPv6 support', details.ipv6Support),
              pair('ENA support', details.enaSupport),
              pair('ENA Express support', details.enaExpressSupport),
              pair('Placement group strategies', details.placementGroupStrategies),
            ],
          },
          {
            type: 'group',
            title: 'Storage',
            items: [
              { label: 'Storage (GB)', value: formatStorage(type.storageGb) },
              pair('Storage type', type.storageType),
              pair('Local instance storage', details.localInstanceStorage),
              pair('Storage disk count', details.storageDiskCount),
              pair('Root device types', details.rootDeviceTypes),
              pair('EBS optimization support', details.ebsOptimizationSupport),
              pair('EBS encryption support', details.ebsEncryptionSupport),
              {
                label: 'EBS bandwidth (baseline / maximum)',
                value: range(
                  details.ebsBaselineBandwidthMbps,
                  details.ebsMaximumBandwidthMbps,
                  'Mbps',
                ),
              },
              {
                label: 'EBS IOPS (baseline / maximum)',
                value: range(details.ebsBaselineIops, details.ebsMaximumIops, 'IOPS'),
              },
              {
                label: 'EBS throughput (baseline / maximum)',
                value: range(
                  details.ebsBaselineThroughputMBps,
                  details.ebsMaximumThroughputMBps,
                  'MB/s',
                ),
              },
              pair('EBS maximum attachments', details.ebsMaximumAttachments),
            ],
          },
          {
            type: 'group',
            title: 'Pricing',
            items: [
              pair('On-Demand Linux pricing', pricing.linux),
              pair('On-Demand Windows pricing', pricing.windows),
              pair('On-Demand SUSE pricing', pricing.suse),
              pair('On-Demand RHEL pricing', pricing.rhel),
              pair('On-Demand Ubuntu Pro pricing', pricing.ubuntuPro),
            ],
          },
          {
            type: 'group',
            title: 'Features',
            items: [
              pair('Hibernation support', details.hibernationSupport),
              pair('Burstable performance support', details.burstablePerformanceSupport),
              pair('Auto recovery support', details.autoRecoverySupport),
              pair('Reboot migration support', details.rebootMigrationSupport),
              pair('Dedicated host support', details.dedicatedHostSupport),
            ],
          },
        ]}
      />
    </SpaceBetween>
  );
}
