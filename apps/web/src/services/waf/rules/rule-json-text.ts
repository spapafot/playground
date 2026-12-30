import { findRepeatedKey, getJsonErrorText } from '../../../utils/json';
import type { RuleJson } from '../waf-types';
import { isGroup } from './json-members';
import { findRuleNameError } from './rule-draft';

const INDENT = 2;

export function toRuleText(rule: RuleJson): string {
  return JSON.stringify(rule, null, INDENT);
}

export type ParsedRule = { rule: RuleJson; error?: undefined } | { rule: null; error: string };

const refused = (error: string): ParsedRule => ({ rule: null, error });

/** Reads the text of the JSON editor. WAF itself checks what is in the statement. */
export function parseRuleText(text: string): ParsedRule {
  if (!text.trim()) return refused('Enter the JSON of a rule.');
  const syntaxError = getJsonErrorText(text);
  if (syntaxError) return refused(syntaxError);
  const repeatedKey = findRepeatedKey(text);
  if (repeatedKey) return refused(`The key "${repeatedKey}" is there twice.`);
  const rule: unknown = JSON.parse(text);
  if (!isGroup(rule)) return refused('Enter one rule as a JSON object.');
  const nameError = findRuleNameError(typeof rule.Name === 'string' ? rule.Name : '');
  if (nameError) return refused(`Name: ${nameError}`);
  if (!isGroup(rule.Statement)) return refused('The rule needs a "Statement".');
  return { rule: rule as RuleJson };
}
