import type { BlueprintSummary, InstanceBundle } from '../../lightsail-types';

export type PlanTypeId = 'general' | 'memory' | 'compute';
export type NetworkTypeId = 'dualstack' | 'ipv6';

interface PlanChoice<Id> {
  id: Id;
  label: string;
  description: string;
}

/** The console's plan types, in its order, with its texts. */
export const PLAN_TYPES: readonly PlanChoice<PlanTypeId>[] = [
  {
    id: 'general',
    label: 'General purpose',
    description:
      'Best for most workloads. Ideal for web servers, development environments, and small to medium databases.',
  },
  {
    id: 'memory',
    label: 'Memory-optimized',
    description:
      'Best for memory-intensive applications. Ideal for in-memory databases, real-time analytics, and applications with high memory demands.',
  },
  {
    id: 'compute',
    label: 'Compute-optimized',
    description:
      'Best for compute-intensive applications. Ideal for batch processing, high-performance computing, and CPU-bound workloads.',
  },
];

export const NETWORK_TYPES: readonly PlanChoice<NetworkTypeId>[] = [
  {
    id: 'dualstack',
    label: 'Dual-stack',
    description:
      'For workloads that require full network compatibility. Includes a public IPv4 and a public IPv6 address.',
  },
  {
    id: 'ipv6',
    label: 'IPv6-only',
    description:
      'For workloads that do not require a public IPv4 address. Includes a public IPv6 address.',
  },
];

/** GetBundles tells the plan type only by the start of the ID, for example m_large_1_0. */
const PLAN_TYPE_OF_ID_PREFIX: Record<string, PlanTypeId> = { m: 'memory', c: 'compute' };

export function planTypeOf(bundle: InstanceBundle): PlanTypeId {
  const prefix = /^([a-z])_/.exec(bundle.bundleId)?.[1] ?? '';
  return PLAN_TYPE_OF_ID_PREFIX[prefix] ?? 'general';
}

export function networkTypeOf(bundle: InstanceBundle): NetworkTypeId {
  return bundle.publicIpv4AddressCount === 0 ? 'ipv6' : 'dualstack';
}

export const planTypeLabel = (id: PlanTypeId): string =>
  PLAN_TYPES.find((planType) => planType.id === id)?.label ?? id;

export const networkTypeLabel = (id: NetworkTypeId): string =>
  NETWORK_TYPES.find((networkType) => networkType.id === id)?.label ?? id;

/** The plan types that have a size: today's Lightsail has no compute-optimized bundle. */
export function offeredPlanTypes(
  bundles: readonly InstanceBundle[],
): readonly PlanChoice<PlanTypeId>[] {
  const offered = new Set(bundles.map(planTypeOf));
  return PLAN_TYPES.filter((planType) => offered.has(planType.id));
}

/** Why "IPv6-only" can't be chosen, or null when it can. */
export function ipv6OnlyProblem(
  bundles: readonly InstanceBundle[],
  planType: PlanTypeId,
  blueprint: Pick<BlueprintSummary, 'name' | 'supportsIpv6Only'> | null,
): string | null {
  if (blueprint && !blueprint.supportsIpv6Only) {
    return `${blueprint.name} isn't compatible with an IPv6-only instance plan.`;
  }
  const hasSize = bundles.some(
    (bundle) => planTypeOf(bundle) === planType && networkTypeOf(bundle) === 'ipv6',
  );
  return hasSize ? null : `${planTypeLabel(planType)} plans have no IPv6-only size.`;
}
