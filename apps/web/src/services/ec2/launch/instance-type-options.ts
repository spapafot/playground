import type { SelectProps } from '@cloudscape-design/components/select';

import type { InstanceTypeSummary } from '../shared/ec2-shared-types';

function price(value: string | null): string {
  return value ?? '-';
}

/** The captured option: the type, "Free tier eligible", then specs and the five prices as tags. */
export function toInstanceTypeOption(type: InstanceTypeSummary): SelectProps.Option {
  const pricing = type.onDemandPricing;
  return {
    value: type.instanceType,
    label: type.instanceType,
    labelTag: type.freeTierEligible ? 'Free tier eligible' : undefined,
    tags: [
      `Family: ${type.family}`,
      `${type.vcpus ?? '-'} vCPU`,
      `${type.memoryGiB ?? '-'} GiB Memory`,
      `Current generation: ${type.currentGeneration}`,
      `On-Demand SUSE base pricing: ${price(pricing.suse)}`,
      `On-Demand RHEL base pricing: ${price(pricing.rhel)}`,
      `On-Demand Linux base pricing: ${price(pricing.linux)}`,
      `On-Demand Ubuntu Pro base pricing: ${price(pricing.ubuntuPro)}`,
      `On-Demand Windows base pricing: ${price(pricing.windows)}`,
    ],
  };
}

/** "i386, x86_64" lists every architecture the type runs. */
export function supportsArchitecture(
  type: InstanceTypeSummary,
  architecture: string | null,
): boolean {
  if (!architecture) return true;
  return (type.architecture ?? '').split(/,\s*/).includes(architecture);
}

/**
 * The types the select offers: those that run the AMI's architecture, current generation unless
 * "All generations" is on. The chosen type always stays listed.
 */
export function offeredInstanceTypes(
  types: readonly InstanceTypeSummary[],
  options: { architecture: string | null; allGenerations: boolean; selected: string | null },
): InstanceTypeSummary[] {
  return types
    .filter(
      (type) =>
        type.instanceType === options.selected ||
        (supportsArchitecture(type, options.architecture) &&
          (options.allGenerations || type.currentGeneration)),
    )
    .sort((a, b) => a.instanceType.localeCompare(b.instanceType, undefined, { numeric: true }));
}

const DEFAULT_TYPE_BY_ARCHITECTURE: Readonly<Record<string, string>> = {
  x86_64: 't3.micro',
  arm64: 't4g.micro',
};

/** After an AMI change: the chosen type when it still runs the AMI, else the console's default. */
export function instanceTypeForArchitecture(
  types: readonly InstanceTypeSummary[],
  current: string | null,
  architecture: string | null,
): string | null {
  const currentType = types.find((type) => type.instanceType === current);
  if (!current || !currentType || supportsArchitecture(currentType, architecture)) return current;
  const fallback = DEFAULT_TYPE_BY_ARCHITECTURE[architecture ?? ''];
  return types.some((type) => type.instanceType === fallback) ? (fallback ?? null) : null;
}
