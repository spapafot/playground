import type { GuardrailName, GuardrailStatuses } from '../route53-types';

export interface Guardrail {
  name: GuardrailName;
  label: string;
  description: string;
  /** Route 53 decides about it, so there is no switch. */
  isManaged?: boolean;
  /** The emulator takes the switch, but refuses nothing because of it. */
  hasNoEffect?: boolean;
}

export const NAME_SERVER_CHECKS: readonly Guardrail[] = [
  {
    name: 'NS_FORMAT_CHECK',
    label: 'Name server format check',
    description:
      "Blocks NS values that don't match the Route 53 name server format, such as misspellings, trailing commas, or invalid TLDs.",
    isManaged: true,
  },
  {
    name: 'NS_DELEGATION_AUTHORITY_CHECK',
    label: 'NS delegation authority check',
    description:
      "Blocks NS records that delegate to Route 53 name servers that don't have a hosted zone for the subdomain.",
    isManaged: true,
  },
  {
    name: 'NS_OCCLUSION_CHECK',
    label: 'NS occlusion check',
    description:
      'Blocks NS record changes that would hide other records in the zone, whether you add a record under an existing delegation or a delegation over existing records.',
  },
];

export const DELETION_CHECKS: readonly Guardrail[] = [
  {
    name: 'ALIAS_TARGET_CHECK',
    label: 'Alias target check',
    description:
      'Blocks deleting a record that an alias record in the same hosted zone still points to.',
  },
  {
    name: 'ACTIVE_RECORD_CHECK',
    label: 'Active record check',
    description: 'Blocks deleting a record that is still receiving queries.',
    hasNoEffect: true,
  },
  {
    name: 'ACTIVE_DELEGATION_CHECK',
    label: 'Active delegation check',
    description: 'Blocks deleting an NS delegation whose subdomain is still receiving queries.',
    hasNoEffect: true,
  },
];

export function isGuardrailOn(statuses: GuardrailStatuses, name: GuardrailName): boolean {
  return statuses[name] === 'ENABLED';
}

/** "Enabled", "Disabled" or "Partially enabled (1 of 3)". */
export function summarizeGuardrails(
  statuses: GuardrailStatuses,
  checks: readonly Guardrail[],
): { text: string; color: 'green' | 'severity-medium' | 'grey' } {
  const enabledCount = checks.filter(({ name }) => isGuardrailOn(statuses, name)).length;
  if (enabledCount === 0) return { text: 'Disabled', color: 'grey' };
  if (enabledCount === checks.length) return { text: 'Enabled', color: 'green' };
  return {
    text: `Partially enabled (${enabledCount} of ${checks.length})`,
    color: 'severity-medium',
  };
}

/** The checks that the user switched, and nothing else. */
export function switchedGuardrails(
  opened: GuardrailStatuses,
  current: GuardrailStatuses,
): GuardrailStatuses {
  return Object.fromEntries(
    Object.entries(current).filter(
      ([name, status]) => (opened[name as GuardrailName] ?? 'DISABLED') !== status,
    ),
  );
}
