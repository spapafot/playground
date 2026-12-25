import { isSameValue } from '../../../utils/changed-fields';
import type { CustomRule } from '../amplify-types';
import type { CustomRuleInput } from './hosting-types';

/** The statuses the API takes, with the console's "Type" labels. */
export const RULE_TYPE_LABELS: Readonly<Record<string, string>> = {
  '200': '200 (Rewrite)',
  '301': '301 (Redirect - Permanent)',
  '302': '302 (Redirect - Temporary)',
  '404': '404 (Redirect)',
  '404-200': '404 (Rewrite)',
};

export const REDIRECTS_DESCRIPTION =
  'Redirects are a way for a web server to reroute navigation from one URL to another. Support ' +
  'for the following HTTP status codes: 200, 301, 302, 404.';

const MAX_RULES = 500;
const MAX_ADDRESS_LENGTH = 2048;

export function ruleTypeLabel(status: string | null): string {
  if (status === null) {
    return '-';
  }
  return RULE_TYPE_LABELS[status] ?? status;
}

/** The editor's JSON: source, target, and status and condition when the rule has one. */
export function rulesJson(rules: readonly CustomRuleInput[]): string {
  const objects = rules.map((rule) => ({
    source: rule.source,
    ...(rule.status ? { status: rule.status } : {}),
    target: rule.target,
    ...(rule.condition ? { condition: rule.condition } : {}),
  }));
  return JSON.stringify(objects, null, 2);
}

export type RulesParseResult = { rules: CustomRuleInput[] } | { error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ruleError(value: unknown, position: number): string | undefined {
  if (!isRecord(value)) {
    return `Rule ${position} must be an object.`;
  }
  for (const field of ['source', 'target', 'status'] as const) {
    const text = value[field];
    if (typeof text !== 'string' || text.trim() === '') {
      return `Rule ${position} needs a "${field}".`;
    }
  }
  if (String(value.source).length > MAX_ADDRESS_LENGTH) {
    return `The source of rule ${position} is longer than ${MAX_ADDRESS_LENGTH} characters.`;
  }
  if (String(value.target).length > MAX_ADDRESS_LENGTH) {
    return `The target of rule ${position} is longer than ${MAX_ADDRESS_LENGTH} characters.`;
  }
  if (!(String(value.status) in RULE_TYPE_LABELS)) {
    return `The status of rule ${position} must be 200, 301, 302, 404 or 404-200.`;
  }
  if (value.condition !== undefined && value.condition !== null) {
    if (typeof value.condition !== 'string') {
      return `The condition of rule ${position} must be text, such as "<US>".`;
    }
  }
  return undefined;
}

/**
 * Reads the editor's JSON into rules, or the first problem in it. A rule of `stored` passes as it
 * is, such as one without a status, so it does not block a change of the others.
 */
export function parseRules(text: string, stored: readonly CustomRule[]): RulesParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { error: `The JSON is not valid: ${(error as Error).message}` };
  }
  if (!Array.isArray(parsed)) {
    return { error: 'The JSON must be an array of rules.' };
  }
  if (parsed.length > MAX_RULES) {
    return { error: `An app can have at most ${MAX_RULES} rules.` };
  }
  const rules: CustomRuleInput[] = [];
  for (const [index, value] of parsed.entries()) {
    const storedRule = stored.find((rule) => isSameValue(JSON.parse(rulesJson([rule]))[0], value));
    if (storedRule) {
      rules.push(storedRule);
      continue;
    }
    const error = ruleError(value, index + 1);
    if (error) {
      return { error };
    }
    const rule = value as Record<string, string | null | undefined>;
    rules.push({
      source: String(rule.source),
      target: String(rule.target),
      status: String(rule.status),
      ...(rule.condition ? { condition: rule.condition } : {}),
    });
  }
  return { rules };
}

export interface RuleExample {
  title: string;
  rules: Omit<CustomRuleInput, 'condition'>[] | CustomRuleInput[];
}

/** The "Examples" side panel (built without a capture). */
export const RULE_EXAMPLES: readonly RuleExample[] = [
  {
    title: 'Single page app',
    rules: [{ source: '/<*>', status: '404-200', target: '/index.html' }],
  },
  {
    title: 'Permanent redirect (301)',
    rules: [{ source: '/docs', status: '301', target: '/documentation' }],
  },
  {
    title: 'Temporary redirect (302)',
    rules: [{ source: '/sale', status: '302', target: '/offers/winter' }],
  },
  {
    title: 'Trailing slash',
    rules: [{ source: '/about/', status: '301', target: '/about' }],
  },
  {
    title: 'Country-based redirect',
    rules: [{ source: '/', status: '302', target: '/fr', condition: '<FR>' }],
  },
];
