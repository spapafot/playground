import { useDedicatedHost } from '../dedicated-hosts/dedicated-hosts-queries';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useInstanceTypes } from '../shared/instance-types-queries';

interface PresetInstanceType {
  /** True once the form can be filled, also when the host or the type turns out to be missing. */
  isReady: boolean;
  /** The chosen type, or the one of the host, or the first of its family that still fits on it. */
  instanceType: InstanceTypeSummary | undefined;
  /** The type of the link, when no instance type has that name. */
  missingType: string | null;
}

/**
 * The type a link fills the launch form with: "Launch instances onto host" names the host, and
 * "Launch instance" of the Instance types list names the type.
 */
export function usePresetInstanceType(
  hostId: string | null,
  instanceType: string | null,
): PresetInstanceType {
  const host = useDedicatedHost(hostId ?? '', { enabled: hostId !== null });
  const instanceTypes = useInstanceTypes();
  const typeName =
    instanceType ??
    host.data?.instanceType ??
    host.data?.capacity.find((item) => item.available > 0)?.instanceType;
  const needsTypes = hostId !== null || instanceType !== null;
  const types = instanceTypes.data?.instanceTypes;
  const found = types?.find((type) => type.instanceType === typeName);
  return {
    isReady: !needsTypes || ((hostId === null || !host.isPending) && !instanceTypes.isPending),
    instanceType: found,
    missingType: types && !found ? instanceType : null,
  };
}
