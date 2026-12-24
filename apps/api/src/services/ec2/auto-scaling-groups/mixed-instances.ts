import type {
  AutoScalingGroup,
  LaunchTemplateSpecification,
  MixedInstancesPolicy,
} from '@aws-sdk/client-auto-scaling';

export interface LaunchTemplateChoice {
  launchTemplateId: string;
  /** $Default, $Latest or a version number. */
  version: string;
}

/** What a mixed instances policy adds to its launch template. */
export interface MixedInstancesSummary {
  /** The instance types of the overrides, in their order of priority. */
  instanceTypes: string[];
  onDemandBaseCapacity: number | null;
  onDemandPercentageAboveBaseCapacity: number | null;
  spotAllocationStrategy: string | null;
}

export function toMixedInstancesSummary(
  policy: MixedInstancesPolicy | undefined,
): MixedInstancesSummary | null {
  if (!policy) return null;
  const distribution = policy.InstancesDistribution;
  return {
    instanceTypes: (policy.LaunchTemplate?.Overrides ?? []).flatMap((override) =>
      override.InstanceType ? [override.InstanceType] : [],
    ),
    onDemandBaseCapacity: distribution?.OnDemandBaseCapacity ?? null,
    onDemandPercentageAboveBaseCapacity: distribution?.OnDemandPercentageAboveBaseCapacity ?? null,
    spotAllocationStrategy: distribution?.SpotAllocationStrategy ?? null,
  };
}

/** The launch template of the group, which sits inside the policy when it has one. */
export function launchTemplateOf(group: AutoScalingGroup): LaunchTemplateSpecification | undefined {
  return (
    group.MixedInstancesPolicy?.LaunchTemplate?.LaunchTemplateSpecification ?? group.LaunchTemplate
  );
}

/** A read answers the ID and the name of a template, a write takes only one of them. */
function toWritable(
  specification: LaunchTemplateSpecification | undefined,
): LaunchTemplateSpecification | undefined {
  return specification?.LaunchTemplateId
    ? { ...specification, LaunchTemplateName: undefined }
    : specification;
}

/**
 * The parameters that give a group another launch template. LaunchTemplate replaces a mixed
 * instances policy, and a policy that is sent replaces the whole old one, so a group with a policy
 * gets its own policy back with only the template changed.
 */
export function launchTemplateParameters(
  group: AutoScalingGroup,
  choice: LaunchTemplateChoice,
): { LaunchTemplate?: LaunchTemplateSpecification; MixedInstancesPolicy?: MixedInstancesPolicy } {
  const specification = { LaunchTemplateId: choice.launchTemplateId, Version: choice.version };
  const policy = group.MixedInstancesPolicy;
  if (!policy) return { LaunchTemplate: specification };
  return {
    MixedInstancesPolicy: {
      ...policy,
      LaunchTemplate: {
        ...policy.LaunchTemplate,
        LaunchTemplateSpecification: specification,
        Overrides: policy.LaunchTemplate?.Overrides?.map((override) => ({
          ...override,
          LaunchTemplateSpecification: toWritable(override.LaunchTemplateSpecification),
        })),
      },
    },
  };
}
