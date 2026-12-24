import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { InfoLink } from '../../../components/InfoLink';
import { toSubnetOption } from '../components/SubnetSelect';
import type { SubnetSummary } from '../shared/ec2-shared-types';
import { useAvailabilityZones, useSubnets } from '../shared/network-queries';

/** Zone name -> chosen subnet ID; a zone is selected while it has an entry. */
export type ZoneSubnets = Readonly<Record<string, string | null>>;

export function validateZones(zones: ZoneSubnets, minZones: number): string | undefined {
  const entries = Object.values(zones);
  if (entries.length < minZones) {
    return minZones > 1
      ? `Select at least ${minZones === 2 ? 'two' : minZones} Availability Zones.`
      : 'Select at least one Availability Zone.';
  }
  return entries.some((subnetId) => !subnetId) ? 'Choose a subnet.' : undefined;
}

/** The chosen subnets, ordered by the names of their zones. */
export function chosenSubnetIds(zones: ZoneSubnets): string[] {
  return Object.entries(zones)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, subnetId]) => subnetId ?? '');
}

/** The zones whose chosen subnet has an IPv6 CIDR block; dualstack can't use the others. */
export function withIpv6Only(zones: ZoneSubnets, subnets: readonly SubnetSummary[]): ZoneSubnets {
  return Object.fromEntries(
    Object.entries(zones).filter(([, subnetId]) =>
      subnets.some((subnet) => subnet.subnetId === subnetId && subnet.ipv6CidrBlock),
    ),
  );
}

interface ZoneSubnetsFieldProps {
  description: string;
  vpcId: string | null;
  zones: ZoneSubnets;
  onChange: (zones: ZoneSubnets) => void;
  errorText?: string;
  /** Offers only subnets with an IPv6 CIDR block. */
  requiresIpv6?: boolean;
  /** Zones that stay selected, with the reason. */
  lockedZones?: { names: readonly string[]; reason: string };
}

/** One checkbox per Availability Zone with a subnet select under a checked zone. */
export function ZoneSubnetsField({
  description,
  vpcId,
  zones,
  onChange,
  errorText,
  requiresIpv6 = false,
  lockedZones,
}: ZoneSubnetsFieldProps) {
  const availabilityZones = useAvailabilityZones();
  const subnets = useSubnets(vpcId ?? undefined);
  // Until the VPC and its subnets load, every zone would look as if it had no subnet
  const isLoading = !vpcId || subnets.isPending || availabilityZones.isPending;
  const loadError = subnets.error ?? availabilityZones.error;
  const subnetsOf = (zoneName: string) =>
    (subnets.data ?? []).filter(
      (subnet) =>
        subnet.availabilityZone === zoneName && (!requiresIpv6 || Boolean(subnet.ipv6CidrBlock)),
    );
  const noSubnetsText = requiresIpv6
    ? 'No subnets with an IPv6 CIDR block in this zone'
    : 'No subnets in this zone';

  function toggleZone(zoneName: string, checked: boolean): void {
    const others = Object.entries(zones).filter(([name]) => name !== zoneName);
    const added = checked ? [[zoneName, subnetsOf(zoneName)[0]?.subnetId ?? null] as const] : [];
    onChange(Object.fromEntries([...others, ...added]));
  }

  function zoneNote(zoneName: string, subnetCount: number): string | undefined {
    if (lockedZones?.names.includes(zoneName)) return lockedZones.reason;
    return subnetCount === 0 ? noSubnetsText : undefined;
  }

  return (
    <FormField
      label="Availability Zones and subnets"
      info={<InfoLink topic="Availability Zones and subnets" />}
      description={description}
      errorText={errorText}
      stretch
    >
      {loadError && (
        <StatusIndicator type="error">
          Failed to load the subnets. {loadError.message}
        </StatusIndicator>
      )}
      {!loadError && isLoading && (
        <StatusIndicator type="loading">Loading Availability Zones</StatusIndicator>
      )}
      {!loadError && !isLoading && (
        <SpaceBetween size="m">
          {(availabilityZones.data ?? []).map((zone) => {
            const zoneSubnets = subnetsOf(zone.zoneName);
            const checked = zone.zoneName in zones;
            const options = zoneSubnets.map(toSubnetOption);
            const controlId = `subnet-${zone.zoneName}`;
            const isLocked = lockedZones?.names.includes(zone.zoneName) ?? false;
            return (
              <SpaceBetween key={zone.zoneName} size="xs">
                <Checkbox
                  checked={checked}
                  // A checked zone can always be cleared, even when its subnet is gone
                  disabled={isLocked || (zoneSubnets.length === 0 && !checked)}
                  description={zoneNote(zone.zoneName, zoneSubnets.length)}
                  onChange={({ detail }) => toggleZone(zone.zoneName, detail.checked)}
                >
                  <Box variant="span" fontWeight="bold">
                    {zone.zoneId ? `${zone.zoneName} (${zone.zoneId})` : zone.zoneName}
                  </Box>
                </Checkbox>
                {checked && (
                  <FormField label="Subnet" controlId={controlId}>
                    <Select
                      controlId={controlId}
                      disabled={isLocked}
                      options={options}
                      selectedOption={
                        options.find((option) => option.value === zones[zone.zoneName]) ?? null
                      }
                      placeholder="Select a subnet"
                      onChange={({ detail }) =>
                        onChange({
                          ...zones,
                          [zone.zoneName]: detail.selectedOption.value ?? null,
                        })
                      }
                    />
                  </FormField>
                )}
              </SpaceBetween>
            );
          })}
        </SpaceBetween>
      )}
    </FormField>
  );
}
