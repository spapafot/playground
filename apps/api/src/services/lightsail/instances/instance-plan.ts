import type { BlueprintSummary, InstanceBundle } from '../catalog/catalog-service.js';

/**
 * Why a bundle cannot run a blueprint, or null when it can. The emulator accepts any pair (a
 * Windows blueprint on a Linux bundle, WordPress on Nano), so Playground checks what AWS does:
 * the bundle supports the blueprint's platform, has at least the blueprint's minimum power, and
 * has a public IPv4 address when the blueprint needs one.
 */
export function planProblem(blueprint: BlueprintSummary, bundle: InstanceBundle): string | null {
  if (blueprint.platform && !bundle.supportedPlatforms.includes(blueprint.platform)) {
    return `The bundle ${bundle.bundleId} does not support the ${blueprint.platform} platform of ${blueprint.blueprintId}.`;
  }
  if (bundle.power < blueprint.minPower) {
    return `The bundle ${bundle.bundleId} is too small for ${blueprint.blueprintId}; choose a larger size.`;
  }
  if (isIpv6Only(bundle) && !blueprint.supportsIpv6Only) {
    return ipv6OnlyBlueprintProblem(blueprint.name);
  }
  return null;
}

export const ipv6OnlyBlueprintProblem = (blueprintName: string): string =>
  `${blueprintName} isn't compatible with an IPv6-only instance plan.`;

/** An IPv6-only plan: it costs less, and its instances have no public IPv4 address. */
export function isIpv6Only(bundle: InstanceBundle): boolean {
  return bundle.publicIpv4AddressCount === 0;
}

/** Why a bundle cannot hold a snapshot's disk (AWS needs one at least as large), or null. */
export function snapshotSizeProblem(
  snapshotName: string,
  snapshotSizeInGb: number | null,
  bundle: InstanceBundle,
): string | null {
  if (snapshotSizeInGb === null || bundle.diskSizeInGb >= snapshotSizeInGb) return null;
  return `The bundle ${bundle.bundleId} has a ${bundle.diskSizeInGb} GB disk, smaller than the ${snapshotSizeInGb} GB of ${snapshotName}.`;
}
