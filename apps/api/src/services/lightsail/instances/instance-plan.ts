import type { BlueprintSummary, InstanceBundle } from '../catalog/catalog-service.js';

/**
 * Why a bundle cannot run a blueprint, or null when it can. The emulator accepts any pair (a
 * Windows blueprint on a Linux bundle, WordPress on Nano), so Playground checks what AWS does:
 * the bundle supports the blueprint's platform and has at least the blueprint's minimum power.
 */
export function planProblem(blueprint: BlueprintSummary, bundle: InstanceBundle): string | null {
  if (blueprint.platform && !bundle.supportedPlatforms.includes(blueprint.platform)) {
    return `The bundle ${bundle.bundleId} does not support the ${blueprint.platform} platform of ${blueprint.blueprintId}.`;
  }
  if (bundle.power < blueprint.minPower) {
    return `The bundle ${bundle.bundleId} is too small for ${blueprint.blueprintId}; choose a larger size.`;
  }
  return null;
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
