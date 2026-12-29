import type { CustomResponseBody, Rule } from '@aws-sdk/client-wafv2';
import { isDeepStrictEqual } from 'node:util';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { withoutMembers } from '../waf-common.js';
import { assertKnownStatements, fromRuleJson, type RuleJson, toRuleJson } from '../rule-json.js';

/** A web ACL or a rule group: both hold rules and the response bodies that the rules use. */
export interface RuleHolder {
  Rules?: Rule[];
  CustomResponseBodies?: Record<string, CustomResponseBody>;
}

/** As WAF answers for a name that is taken. */
export function duplicateError(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'WAFDuplicateItemException',
    $metadata: { httpStatusCode: 409 },
  });
}

const nameTakenError = (what: string, name: string) =>
  duplicateError(`A ${what} with the name ${name} already exists.`);

function sortedRules({ Rules: rules = [] }: RuleHolder): Rule[] {
  return [...rules].sort((first, second) => (first.Priority ?? 0) - (second.Priority ?? 0));
}

/** The number after the highest one, so that the new rule is evaluated last. */
function lastPriority({ Rules: rules = [] }: RuleHolder): number {
  return Math.max(-1, ...rules.map((rule) => rule.Priority ?? 0)) + 1;
}

/** Adds a rule: after all others, unless its JSON has a priority. */
export function addRule<Holder extends RuleHolder>(holder: Holder, json: RuleJson): Holder {
  const { Rules: rules = [] } = holder;
  if (rules.some((rule) => rule.Name === json.Name)) throw nameTakenError('rule', json.Name);
  assertKnownStatements(json);
  const rule = fromRuleJson({ ...json, Priority: json.Priority ?? lastPriority(holder) });
  return { ...holder, Rules: [...rules, rule] };
}

/** The rules of a new web ACL or rule group, each one after the one before it. */
export function addRules(rules: readonly RuleJson[]): Rule[] {
  const empty: Required<Pick<RuleHolder, 'Rules'>> = { Rules: [] };
  return rules.reduce((holder, rule) => addRule(holder, rule), empty).Rules;
}

const withoutPriority = (rule: RuleJson) => withoutMembers(rule, ['Priority']);

export interface RuleEdit {
  rule: RuleJson;
  /** The rule as the form was opened with. */
  loaded: RuleJson;
}

/** Replaces one rule, unless somebody else changed or deleted it. The other rules stay. */
export function replaceRule<Holder extends RuleHolder>(
  holder: Holder,
  { rule: edited, loaded }: RuleEdit,
): Holder {
  const { Rules: rules = [] } = holder;
  const subject = `Rule ${loaded.Name}`;
  const index = rules.findIndex((rule) => rule.Name === loaded.Name);
  const current = rules[index];
  if (!current) throw changedSinceOpenedError(subject, 'was removed');
  const currentJson = toRuleJson(current);
  // Somebody who only moved the rules changed nothing in this one
  if (!isDeepStrictEqual(withoutPriority(currentJson), withoutPriority(loaded))) {
    throw changedSinceOpenedError(subject);
  }
  if (isDeepStrictEqual(edited, loaded)) return holder;
  if (edited.Name !== loaded.Name && rules.some((rule) => rule.Name === edited.Name)) {
    throw nameTakenError('rule', edited.Name);
  }
  assertKnownStatements(edited, loaded);
  const isMoved = edited.Priority !== undefined && edited.Priority !== loaded.Priority;
  const priority = isMoved ? edited.Priority : current.Priority;
  const replaced = fromRuleJson({ ...edited, Priority: priority });
  return { ...holder, Rules: rules.map((rule, place) => (place === index ? replaced : rule)) };
}

export function deleteRule<Holder extends RuleHolder>(holder: Holder, name: string): Holder {
  const { Rules: rules = [] } = holder;
  if (!rules.some((rule) => rule.Name === name)) {
    throw changedSinceOpenedError(`Rule ${name}`, 'was removed');
  }
  return { ...holder, Rules: rules.filter((rule) => rule.Name !== name) };
}

export interface OrderEdit {
  /** The names of all rules in the new order. */
  names: readonly string[];
  /** The order that the page was opened with. */
  loaded: readonly string[];
}

/**
 * Moves the rules. They share out the priorities that they have now, so that gaps between the
 * numbers stay. Refused when rules were added, deleted or moved elsewhere.
 */
export function reorderRules<Holder extends RuleHolder>(
  holder: Holder,
  { names, loaded }: OrderEdit,
): Holder {
  const current = sortedRules(holder);
  const currentNames = current.map((rule) => rule.Name);
  const isSameSet = isDeepStrictEqual([...names].sort(), [...loaded].sort());
  if (!isDeepStrictEqual(currentNames, [...loaded]) || !isSameSet) {
    throw changedSinceOpenedError('The order of the rules');
  }
  const priorities = new Map(names.map((name, place) => [name, current[place]?.Priority]));
  return {
    ...holder,
    Rules: holder.Rules?.map((rule) => ({
      ...rule,
      Priority: priorities.get(rule.Name ?? '') ?? rule.Priority,
    })),
  };
}

export interface ResponseBodyEdit {
  body: CustomResponseBody;
  /** The body as the form was opened with; null for a new one. */
  loaded: CustomResponseBody | null;
}

/** Adds or replaces one response body. The others stay. */
export function putResponseBody<Holder extends RuleHolder>(
  holder: Holder,
  name: string,
  { body, loaded }: ResponseBodyEdit,
): Holder {
  const { CustomResponseBodies: bodies = {} } = holder;
  const current = Object.hasOwn(bodies, name) ? bodies[name] : undefined;
  if (!loaded && current) throw nameTakenError('response body', name);
  if (loaded && !current) {
    throw changedSinceOpenedError(`Response body ${name}`, 'was removed');
  }
  if (loaded && !isDeepStrictEqual({ ...current }, { ...current, ...loaded })) {
    throw changedSinceOpenedError(`Response body ${name}`);
  }
  return { ...holder, CustomResponseBodies: { ...bodies, [name]: { ...current, ...body } } };
}

/** WAF refuses to delete one that a rule uses, and says so. */
export function deleteResponseBody<Holder extends RuleHolder>(
  holder: Holder,
  name: string,
): Holder {
  const { [name]: deleted, ...bodies } = holder.CustomResponseBodies ?? {};
  if (!deleted) throw changedSinceOpenedError(`Response body ${name}`, 'was removed');
  return {
    ...holder,
    CustomResponseBodies: Object.keys(bodies).length > 0 ? bodies : undefined,
  };
}
