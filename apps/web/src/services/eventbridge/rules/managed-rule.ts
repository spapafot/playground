import type { RuleSummary } from '../eventbridge-types';

/** EventBridge refuses to change these rules, for example the one that fills an archive. */
export const MANAGED_RULE_REASON =
  "Rules managed by an AWS service, such as the rule of an archive, can't be changed.";

export function isManagedRule(rule: Pick<RuleSummary, 'managedBy'>): boolean {
  return rule.managedBy !== null;
}
