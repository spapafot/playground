import { useDedicatedHost } from '../dedicated-hosts/dedicated-hosts-queries';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useInstanceTypes } from '../shared/instance-types-queries';

interface TargetHost {
  /** True once the form can be filled, also when the host turns out to be missing. */
  isReady: boolean;
  /** The type of the host, or the first type of its family that still fits on it. */
  instanceType: InstanceTypeSummary | undefined;
}

/** What "Launch instances onto host" fills the launch form with. */
export function useTargetHost(hostId: string | null): TargetHost {
  const host = useDedicatedHost(hostId ?? '', { enabled: hostId !== null });
  const instanceTypes = useInstanceTypes();
  const typeName =
    host.data?.instanceType ?? host.data?.capacity.find((item) => item.available > 0)?.instanceType;
  return {
    isReady: hostId === null || (!host.isPending && !instanceTypes.isPending),
    instanceType: instanceTypes.data?.instanceTypes.find((type) => type.instanceType === typeName),
  };
}
