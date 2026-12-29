import type { SelectProps } from '@cloudscape-design/components/select';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { agentCoreKeys } from '../agentcore-queries';
import type { OperatingSystem } from './capacity-types';

export interface InstanceType {
  instanceType: string;
  /** For example "arm64" or "x86_64". */
  architecture: string | null;
  vcpus: number | null;
  memoryGiB: number | null;
  networkPerformance: string | null;
}

const ARCHITECTURES: Record<OperatingSystem, string> = {
  LINUX_ARM64: 'arm64',
  LINUX_X86_64: 'x86_64',
};

/** The lookup of the EC2 service, kept under AgentCore's own key. */
export function useInstanceTypes(): UseQueryResult<InstanceType[], ApiError> {
  return useQuery<InstanceType[], ApiError>({
    queryKey: agentCoreKeys.instanceTypes,
    queryFn: async () =>
      (await request<{ instanceTypes: InstanceType[] }>('/ec2/instance-types')).instanceTypes,
  });
}

/** The types that run the operating system, in the order m5.large, m5.2xlarge, m5.12xlarge. */
export function matchingInstanceTypes(
  types: readonly InstanceType[],
  operatingSystem: OperatingSystem,
): InstanceType[] {
  return types
    .filter(({ architecture }) => architecture?.includes(ARCHITECTURES[operatingSystem]))
    .sort((a, b) => a.instanceType.localeCompare(b.instanceType, undefined, { numeric: true }));
}

export function instanceTypeOptions(
  types: readonly InstanceType[],
  operatingSystem: OperatingSystem,
): SelectProps.Option[] {
  return matchingInstanceTypes(types, operatingSystem).map(
    ({ instanceType, vcpus, memoryGiB }) => ({
      value: instanceType,
      label: instanceType,
      labelTag: `${vcpus ?? '-'} vCPU, ${memoryGiB ?? '-'} GiB Memory`,
    }),
  );
}
