import type { RuleJson, VisibilityConfig, WafJson } from '../waf-types';

/** The console switches both on for a new rule and names the metric like the rule. */
export function newVisibilityConfig(metricName: string): VisibilityConfig {
  return { SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName: metricName };
}

/** The name that the console gives to the rule for a managed group. */
export function managedRuleName(vendorName: string, groupName: string): string {
  return `${vendorName}-${groupName}`;
}

export function managedGroupStatement(vendorName: string, name: string): WafJson {
  return { ManagedRuleGroupStatement: { VendorName: vendorName, Name: name } };
}

/** The rule that adds a managed group with its default version and all of its own actions. */
export function newManagedGroupRule(vendorName: string, groupName: string): RuleJson {
  const name = managedRuleName(vendorName, groupName);
  return {
    Name: name,
    Statement: managedGroupStatement(vendorName, groupName),
    OverrideAction: { None: {} },
    VisibilityConfig: newVisibilityConfig(name),
  };
}
