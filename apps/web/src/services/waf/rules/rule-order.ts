import type { RuleGroupDetail, RuleJson } from '../waf-types';

/** The rules in the order in which WAF evaluates them. */
export function sortedRules({ document }: Pick<RuleGroupDetail, 'document'>): RuleJson[] {
  return [...(document.Rules ?? [])].sort(
    (first, second) => (first.Priority ?? 0) - (second.Priority ?? 0),
  );
}

export function isInCountMode({ Action, OverrideAction }: RuleJson): boolean {
  return Action?.Count !== undefined || OverrideAction?.Count !== undefined;
}

/**
 * The user's order for the rules that are there now, after somebody else added or deleted some.
 * Added rules come last, as every new rule does.
 */
export function mergeOrder(mine: readonly string[], current: readonly string[]): string[] {
  return [
    ...mine.filter((name) => current.includes(name)),
    ...current.filter((name) => !mine.includes(name)),
  ];
}
