import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';
import type { RuleJson, WafJson } from '../waf-types';
import {
  type ActionDraft,
  type ActionErrors,
  actionTypeOf,
  findActionErrors,
  hasActionErrors,
  newActionDraft,
  toAction,
  toActionDraft,
} from './action-draft';
import {
  buildCombined,
  type CombinedDraft,
  type CombinedErrors,
  findCombinedErrors,
  hasCombinedErrors,
  NEW_COMBINED,
  parseCombined,
} from './combined-draft';
import {
  buildGroupStatement,
  findGroupErrors,
  type GroupDraft,
  type GroupErrors,
  hasGroupErrors,
  parseGroup,
} from './group-draft';
import { newVisibilityConfig } from './new-rule';
import {
  buildRate,
  findRateErrors,
  hasRateErrors,
  NEW_RATE,
  parseRate,
  type RateDraft,
  type RateErrors,
} from './rate-draft';

/** What the rule looks for, by the form that shows it. */
export type RuleContent =
  | { kind: 'custom'; statement: CombinedDraft }
  | { kind: 'rate'; rate: RateDraft }
  | { kind: 'group'; group: GroupDraft };

/** A rule in the form of the visual editor. */
export interface RuleDraft {
  name: string;
  content: RuleContent;
  /** Not used for a rule group, whose rules have their own actions. */
  action: ActionDraft;
  labels: string[];
}

function newDraft(content: RuleContent): RuleDraft {
  return { name: '', content, action: newActionDraft('Block'), labels: [] };
}

export const newCustomDraft = (statement: CombinedDraft = NEW_COMBINED): RuleDraft =>
  newDraft({ kind: 'custom', statement });
export const newRateDraft = (): RuleDraft => newDraft({ kind: 'rate', rate: NEW_RATE });
export const newGroupDraft = (name: string, group: GroupDraft): RuleDraft => ({
  ...newDraft({ kind: 'group', group }),
  name,
});

function parseContent(rule: RuleJson): RuleContent | null {
  const rate = parseRate(rule.Statement);
  if (rate) return { kind: 'rate', rate };
  const group = parseGroup(rule);
  if (group) return { kind: 'group', group };
  const statement = parseCombined(rule.Statement);
  return statement && { kind: 'custom', statement };
}

function buildContent(content: RuleContent): WafJson {
  switch (content.kind) {
    case 'rate':
      return buildRate(content.rate);
    case 'group':
      return buildGroupStatement(content.group);
    case 'custom':
      return buildCombined(content.statement);
  }
}

/** The name of the metric follows the name of a new rule, as long as nobody gave it another. */
function visibilityOf(name: string, base: RuleJson | null, isNew: boolean): WafJson | undefined {
  if (!base) return { VisibilityConfig: newVisibilityConfig(name) };
  const { VisibilityConfig: config, Name: baseName } = base;
  if (!isNew || !config || config.MetricName !== baseName) return undefined;
  return { VisibilityConfig: { ...config, MetricName: name } };
}

interface BuildOptions {
  /** The rule that the draft was made from. All members without a field come from it. */
  base: RuleJson | null;
  isNew: boolean;
}

/** The rule as WAF stores it. */
export function buildRule(draft: RuleDraft, { base, isNew }: BuildOptions): RuleJson {
  const { content } = draft;
  const name = draft.name.trim();
  const labels = draft.labels.map((label) => ({ Name: label.trim() }));
  const rule: RuleJson = {
    ...base,
    Name: name,
    Statement: buildContent(content),
    RuleLabels: labels,
    ...visibilityOf(name, base, isNew),
  };
  if (labels.length === 0) delete rule.RuleLabels;
  if (content.kind !== 'group') return { ...rule, Action: toAction(draft.action, base?.Action) };
  const isStoredMode =
    base && (base.OverrideAction?.Count !== undefined) === content.group.isCountOnly;
  if (isStoredMode) return rule;
  return { ...rule, OverrideAction: content.group.isCountOnly ? { Count: {} } : { None: {} } };
}

/**
 * The rule for the visual editor. Null when a member of it has no field there: the rule is then
 * edited as JSON, so that a save can't lose anything.
 */
export function toRuleDraft(rule: RuleJson): RuleDraft | null {
  const content = parseContent(rule);
  // The field for the action would show an action that it doesn't know as another one
  const hasField = content?.kind === 'group' || actionTypeOf(rule.Action) !== undefined;
  if (!content || !hasField) return null;
  const draft: RuleDraft = {
    name: rule.Name,
    content,
    action: toActionDraft(rule.Action, 'Block'),
    labels: rule.RuleLabels?.map(({ Name }) => Name) ?? [],
  };
  return isSameValue(buildRule(draft, { base: rule, isNew: false }), rule) ? draft : null;
}

export interface RuleErrors {
  name?: string;
  action?: ActionErrors;
  /** By the position of the label. */
  labels: (string | undefined)[];
  statement?: CombinedErrors;
  rate?: RateErrors;
  group?: GroupErrors;
}

const NAME_PATTERN = /^[\w-]{1,128}$/;
const LABEL_PATTERN = /^[\w-]{1,256}(:[\w-]{1,256}){0,5}$/;
const RESERVED_LABEL_PARTS: ReadonlySet<string> = new Set([
  'awswaf',
  'aws',
  'waf',
  'rulegroup',
  'webacl',
  'regexpatternset',
  'ipset',
  'managed',
]);

export function findRuleNameError(name: string): string | undefined {
  return NAME_PATTERN.test(name.trim())
    ? undefined
    : 'Names must use 1-128 characters from A-Z, a-z, 0-9, hyphen, and underscore.';
}

function findLabelError(label: string): string | undefined {
  const text = label.trim();
  if (!LABEL_PATTERN.test(text)) {
    return 'Enter a name with up to 5 namespaces before it, separated by colons, such as namespace1:name.';
  }
  const reserved = text.split(':').find((part) => RESERVED_LABEL_PARTS.has(part.toLowerCase()));
  return reserved && `"${reserved}" is a reserved name.`;
}

function findContentErrors(content: RuleContent, opened: RuleContent | undefined) {
  switch (content.kind) {
    case 'group':
      return {
        group: findGroupErrors(content.group, opened?.kind === 'group' ? opened.group : undefined),
      };
    case 'rate':
      return {
        rate: findRateErrors(content.rate, opened?.kind === 'rate' ? opened.rate : undefined),
      };
    case 'custom':
      return {
        statement: findCombinedErrors(
          content.statement,
          opened?.kind === 'custom' ? opened.statement : undefined,
        ),
      };
  }
}

/**
 * What the user has to correct. The stored rule works with what it has, so an error about a part
 * that is still as in `opened` must not block another change.
 */
export function findRuleErrors(draft: RuleDraft, opened?: RuleDraft): RuleErrors {
  const { name, content, action, labels } = draft;
  const isGroup = content.kind === 'group';
  const fields = {
    name: findRuleNameError(name),
    // A rule group has no field for an action
    action: isGroup ? undefined : findActionErrors(action),
  };
  return {
    ...errorsOfChanges(fields, draft, opened),
    // The same for labels
    labels: labels.map((label) =>
      isGroup || opened?.labels.includes(label) ? undefined : findLabelError(label),
    ),
    ...findContentErrors(content, opened?.content),
  };
}

export function hasRuleErrors(errors: RuleErrors): boolean {
  const { name, action, labels, statement, rate, group } = errors;
  return (
    Boolean(name) ||
    labels.some(Boolean) ||
    (action !== undefined && hasActionErrors(action)) ||
    (statement !== undefined && hasCombinedErrors(statement)) ||
    (rate !== undefined && hasRateErrors(rate)) ||
    (group !== undefined && hasGroupErrors(group))
  );
}
