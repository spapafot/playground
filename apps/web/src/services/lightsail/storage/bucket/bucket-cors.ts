import { getJsonErrorText } from '../../../../utils/json';
import type { BucketCorsRule } from '../storage-types';

const JSON_INDENT_SPACES = 2;
const MAX_RULES = 20;
const MAX_ID_LENGTH = 255;
const RULE_FIELDS = [
  'id',
  'allowedMethods',
  'allowedOrigins',
  'allowedHeaders',
  'exposeHeaders',
  'maxAgeSeconds',
];
const ALLOWED_METHODS = ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'];

interface ParsedCorsRules {
  rules: BucketCorsRule[];
  errorText: string | null;
}

/** The document that `aws lightsail update-bucket --cors` takes; no text for no rules. */
export function formatCorsRules(rules: readonly BucketCorsRule[]): string {
  return rules.length > 0 ? JSON.stringify({ rules }, null, JSON_INDENT_SPACES) : '';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function ruleError(rule: unknown): string | null {
  if (!isObject(rule)) return 'must be a JSON object.';
  const unknownField = Object.keys(rule).find((field) => !RULE_FIELDS.includes(field));
  if (unknownField) {
    return `has the field "${unknownField}". A rule can have ${RULE_FIELDS.join(', ')}.`;
  }
  const { id, allowedMethods, allowedOrigins, allowedHeaders, exposeHeaders, maxAgeSeconds } = rule;
  if (id !== undefined && typeof id !== 'string') return 'needs "id" as text.';
  if (id !== undefined && id.length > MAX_ID_LENGTH) {
    return `has an "id" of ${id.length} characters. Use at most ${MAX_ID_LENGTH}.`;
  }
  if (!isTextList(allowedMethods) || allowedMethods.length === 0) {
    return 'needs "allowedMethods", a list such as ["GET", "PUT"].';
  }
  const wrongMethod = allowedMethods.find((method) => !ALLOWED_METHODS.includes(method));
  if (wrongMethod !== undefined) {
    return `has the method "${wrongMethod}". Use ${ALLOWED_METHODS.join(', ')}.`;
  }
  if (!isTextList(allowedOrigins) || allowedOrigins.length === 0) {
    return 'needs "allowedOrigins", a list such as ["https://www.example.com"].';
  }
  if (allowedHeaders !== undefined && !isTextList(allowedHeaders)) {
    return 'needs "allowedHeaders" as a list of text values.';
  }
  if (exposeHeaders !== undefined && !isTextList(exposeHeaders)) {
    return 'needs "exposeHeaders" as a list of text values.';
  }
  if (maxAgeSeconds !== undefined && !Number.isInteger(maxAgeSeconds)) {
    return 'needs "maxAgeSeconds" as a whole number.';
  }
  return null;
}

/** Reads the editor's text, and says in plain words what the first problem is. */
export function parseCorsRules(text: string): ParsedCorsRules {
  const failed = (errorText: string): ParsedCorsRules => ({ rules: [], errorText });
  if (!text.trim()) return { rules: [], errorText: null };
  const syntaxError = getJsonErrorText(text);
  if (syntaxError) return failed(syntaxError);
  const document: unknown = JSON.parse(text);
  if (!isObject(document) || !Array.isArray(document.rules) || Object.keys(document).length > 1) {
    return failed('Enter an object with a list of rules: {"rules": [...]}.');
  }
  const rules: unknown[] = document.rules;
  if (rules.length > MAX_RULES) return failed(`A bucket can have at most ${MAX_RULES} rules.`);
  for (const [index, rule] of rules.entries()) {
    const error = ruleError(rule);
    if (error) return failed(`Rule ${index + 1} ${error}`);
  }
  return { rules: rules as BucketCorsRule[], errorText: null };
}
