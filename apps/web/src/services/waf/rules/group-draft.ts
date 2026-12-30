import type { RuleJson, WafJson } from '../waf-types';
import type { ActionType } from './action-draft';
import { actionTypeOf } from './action-draft';
import {
  buildCombined,
  type CombinedDraft,
  type CombinedErrors,
  findCombinedErrors,
  hasCombinedErrors,
  parseCombined,
} from './combined-draft';
import { groupIn, groupsIn, isGroup, onlyMember, textIn } from './json-members';

/** Which rule group the rule brings in. */
export type GroupRef =
  | { source: 'managed'; vendorName: string; name: string; version: string }
  | { source: 'own'; arn: string };

export interface ActionOverride {
  ruleName: string;
  action: ActionType;
}

/** A rule that brings in a rule group. */
export interface GroupDraft {
  group: GroupRef;
  /** Counts what the group would do, instead of doing it. */
  isCountOnly: boolean;
  overrides: ActionOverride[];
  /** Null when the group inspects all requests. Only managed groups have it. */
  scopeDown: CombinedDraft | null;
}

export function newManagedGroup(vendorName: string, name: string): GroupDraft {
  return {
    group: { source: 'managed', vendorName, name, version: '' },
    isCountOnly: false,
    overrides: [],
    scopeDown: null,
  };
}

export function newOwnGroup(arn: string): GroupDraft {
  return { group: { source: 'own', arn }, isCountOnly: false, overrides: [], scopeDown: null };
}

function parseOverrides(content: WafJson): ActionOverride[] | null {
  const overrides = groupsIn(content, 'RuleActionOverrides').map((override) => ({
    ruleName: textIn(override, 'Name'),
    action: actionTypeOf(groupIn(override, 'ActionToUse')),
  }));
  return overrides.every((override): override is ActionOverride => override.action !== undefined)
    ? overrides
    : null;
}

function parseGroupRef(type: string, content: WafJson): GroupRef | null {
  if (type === 'RuleGroupReferenceStatement') return { source: 'own', arn: textIn(content, 'ARN') };
  if (type !== 'ManagedRuleGroupStatement') return null;
  return {
    source: 'managed',
    vendorName: textIn(content, 'VendorName'),
    name: textIn(content, 'Name'),
    version: textIn(content, 'Version'),
  };
}

/** The fields for a rule with a rule group. Null for another rule, or a part without fields. */
export function parseGroup({ Statement, OverrideAction }: RuleJson): GroupDraft | null {
  const member = onlyMember(Statement);
  if (!member) return null;
  const [type, content] = member;
  const group = parseGroupRef(type, content);
  const overrides = parseOverrides(content);
  const scopeDown = isGroup(content.ScopeDownStatement)
    ? parseCombined(content.ScopeDownStatement)
    : null;
  if (!group || !overrides || (content.ScopeDownStatement !== undefined && !scopeDown)) return null;
  return { group, isCountOnly: OverrideAction?.Count !== undefined, overrides, scopeDown };
}

export function buildGroupStatement({ group, overrides, scopeDown }: GroupDraft): WafJson {
  const actions = overrides.length > 0 && {
    RuleActionOverrides: overrides.map(({ ruleName, action }) => ({
      Name: ruleName,
      ActionToUse: { [action]: {} },
    })),
  };
  if (group.source === 'own') {
    return { RuleGroupReferenceStatement: { ARN: group.arn, ...actions } };
  }
  return {
    ManagedRuleGroupStatement: {
      VendorName: group.vendorName,
      Name: group.name,
      ...(group.version && { Version: group.version }),
      ...(scopeDown && { ScopeDownStatement: buildCombined(scopeDown) }),
      ...actions,
    },
  };
}

/** The override of one rule: `action`, or none when it is the rule's own action. */
export function withOverride(
  overrides: readonly ActionOverride[],
  ruleName: string,
  action: ActionType | null,
): ActionOverride[] {
  if (action === null) return overrides.filter((override) => override.ruleName !== ruleName);
  const isOverridden = overrides.some((override) => override.ruleName === ruleName);
  if (!isOverridden) return [...overrides, { ruleName, action }];
  return overrides.map((override) =>
    override.ruleName === ruleName ? { ruleName, action } : override,
  );
}

export interface GroupErrors {
  group?: string;
  scopeDown?: CombinedErrors;
}

/** Without errors about what is still as in `opened`, which is stored. */
export function findGroupErrors(
  { group, scopeDown }: GroupDraft,
  opened?: GroupDraft,
): GroupErrors {
  return {
    group: group.source === 'own' && !group.arn ? 'Choose a rule group.' : undefined,
    scopeDown: scopeDown ? findCombinedErrors(scopeDown, opened?.scopeDown) : undefined,
  };
}

export function hasGroupErrors({ group, scopeDown }: GroupErrors): boolean {
  return Boolean(group) || (scopeDown !== undefined && hasCombinedErrors(scopeDown));
}
