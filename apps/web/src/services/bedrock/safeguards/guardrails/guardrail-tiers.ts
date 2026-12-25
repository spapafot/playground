import type { GuardrailTier, GuardrailTiers, TieredPolicy } from '../safeguards-types';

interface GuardrailProfile {
  id: string;
  name: string;
  /** The Regions that it can route requests to. */
  regions: readonly string[];
}

/**
 * The guardrail profiles that AWS defines for us-east-1, from its user guide. Bedrock has no
 * operation that lists them.
 */
export const GUARDRAIL_PROFILES: readonly GuardrailProfile[] = [
  {
    id: 'us.guardrail.v1:0',
    name: 'US Guardrail v1:0',
    regions: ['us-east-1', 'us-east-2', 'us-west-2'],
  },
];

/** What the details show without a guardrail profile, and without a KMS key of the user. */
export const NOT_ENABLED = 'Not enabled';
export const DEFAULT_KEY = 'AWS managed key';

export const DEFAULT_GUARDRAIL_PROFILE = 'us.guardrail.v1:0';

export const TIERED_POLICIES: readonly TieredPolicy[] = [
  'contentFilters',
  'deniedTopics',
  'contextualGrounding',
];

export const TIER_LABELS: Record<TieredPolicy, string> = {
  contentFilters: 'Content filters tier',
  deniedTopics: 'Denied topics tier',
  contextualGrounding: 'Contextual grounding tier',
};

export const CLASSIC_TIERS: Record<TieredPolicy, GuardrailTier> = {
  contentFilters: 'CLASSIC',
  deniedTopics: 'CLASSIC',
  contextualGrounding: 'CLASSIC',
};

/** AWS takes longer topic definitions in the Standard tier. */
export const MAX_DEFINITION_LENGTH: Record<GuardrailTier, number> = {
  CLASSIC: 200,
  STANDARD: 1000,
};

export function tierLabel(tier: GuardrailTier): string {
  return tier === 'STANDARD' ? 'Standard' : 'Classic';
}

/** A Standard tier without a guardrail profile, which AWS refuses. */
export function lacksProfile(tiers: GuardrailTiers, policy: TieredPolicy): boolean {
  return tiers[policy] === 'STANDARD' && tiers.guardrailProfileId === null;
}

/** One text per value, for the note about a change made elsewhere. */
export function describeTiers(tiers: GuardrailTiers): string[] {
  return [
    `Guardrail profile ${tiers.guardrailProfileId ?? 'none'}`,
    ...TIERED_POLICIES.map((policy) => `${TIER_LABELS[policy]} ${tierLabel(tiers[policy])}`),
  ];
}
