import type {
  CacheBehavior,
  DefaultCacheBehavior,
  DistributionSummary,
} from '@aws-sdk/client-cloudfront';

/** A distribution with those of its behaviors that use a resource. Null is the default one. */
export interface BehaviorUse {
  distributionId: string;
  description: string | null;
  pathPatterns: (string | null)[];
}

export function findBehaviorUses(
  distributions: readonly DistributionSummary[],
  isUsedBy: (behavior: CacheBehavior | DefaultCacheBehavior) => boolean,
): BehaviorUse[] {
  return distributions.flatMap((distribution) => {
    const { DefaultCacheBehavior: defaultBehavior, CacheBehaviors: ordered } = distribution;
    const pathPatterns = [
      ...(ordered?.Items ?? []).filter(isUsedBy).map((behavior) => behavior.PathPattern ?? ''),
      ...(defaultBehavior && isUsedBy(defaultBehavior) ? [null] : []),
    ];
    return pathPatterns.length === 0
      ? []
      : [
          {
            distributionId: distribution.Id ?? '',
            description: distribution.Comment || null,
            pathPatterns,
          },
        ];
  });
}
