import type { Rule } from '@aws-sdk/client-wafv2';
import { z } from 'zod';

/**
 * A rule, web ACL or rule group in the JSON form of AWS, which the pages read and write. It keeps
 * all members, also those that Playground doesn't know. Search texts are plain text.
 */
export type WafJson = Record<string, unknown>;

export interface RuleJson extends WafJson {
  Name: string;
  Priority?: number;
  Statement: WafJson;
}

const SEARCH_STRING = 'SearchString';
/** For a search text that is no UTF-8 text, so that a save keeps its bytes. */
const SEARCH_STRING_BASE64 = 'SearchStringBase64';

function searchStringMember(bytes: Uint8Array): [string, string] {
  const buffer = Buffer.from(bytes);
  const text = buffer.toString('utf8');
  return Buffer.from(text, 'utf8').equals(buffer)
    ? [SEARCH_STRING, text]
    : [SEARCH_STRING_BASE64, buffer.toString('base64')];
}

/** The JSON form of what the SDK read. */
export function toWafJson<Json>(value: unknown): Json {
  if (Array.isArray(value)) return value.map((entry) => toWafJson(entry)) as Json;
  if (typeof value !== 'object' || value === null) return value as Json;
  const members = Object.entries(value)
    .filter(([, member]) => member !== undefined)
    .map(([name, member]) =>
      member instanceof Uint8Array ? searchStringMember(member) : [name, toWafJson(member)],
    );
  return Object.fromEntries(members) as Json;
}

/** The SDK's form of the JSON. */
export function fromWafJson<Value>(json: unknown): Value {
  if (Array.isArray(json)) return json.map((entry) => fromWafJson(entry)) as Value;
  if (typeof json !== 'object' || json === null) return json as Value;
  const members = Object.entries(json).map(([name, member]) => {
    if (typeof member === 'string') {
      if (name === SEARCH_STRING) return [name, new Uint8Array(Buffer.from(member, 'utf8'))];
      if (name === SEARCH_STRING_BASE64) {
        return [SEARCH_STRING, new Uint8Array(Buffer.from(member, 'base64'))];
      }
    }
    return [name, fromWafJson(member)];
  });
  return Object.fromEntries(members) as Value;
}

export const toRuleJson = (rule: Rule): RuleJson => toWafJson<RuleJson>(rule);
export const fromRuleJson = (json: RuleJson): Rule => fromWafJson<Rule>(json);

function isObject(value: unknown): value is WafJson {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The statements directly inside a statement: those of AND, OR, NOT and the scope-down ones. */
function innerStatements(content: unknown): unknown[] {
  if (!isObject(content)) return [];
  const { Statement: single, Statements: several, ScopeDownStatement: scopeDown } = content;
  return [single, scopeDown, ...(Array.isArray(several) ? several : [])].filter(
    (statement) => statement !== undefined,
  );
}

/** The names of all statement types in a statement; undefined for one without exactly one type. */
function statementTypes(statement: unknown): (string | undefined)[] {
  const members = isObject(statement) ? Object.entries(statement) : [];
  const [member] = members;
  if (!member || members.length > 1) return [undefined];
  const [type, content] = member;
  return [type, ...innerStatements(content).flatMap(statementTypes)];
}

const STATEMENT_TYPES: ReadonlySet<string> = new Set([
  'AndStatement',
  'AsnMatchStatement',
  'ByteMatchStatement',
  'GeoMatchStatement',
  'IPSetReferenceStatement',
  'LabelMatchStatement',
  'ManagedRuleGroupStatement',
  'NotStatement',
  'OrStatement',
  'RateBasedStatement',
  'RegexMatchStatement',
  'RegexPatternSetReferenceStatement',
  'RuleGroupReferenceStatement',
  'SizeConstraintStatement',
  'SqliMatchStatement',
  'XssMatchStatement',
]);

/** A rule as the pages send it. The emulator takes an empty statement, which would match nothing. */
export const ruleSchema = z.looseObject({
  Name: z.string().min(1, 'Enter a name'),
  Priority: z.number().int().min(0).optional(),
  Statement: z
    .record(z.string(), z.unknown())
    .refine(
      (statement) => statementTypes(statement).every((type) => type !== undefined),
      'Each statement needs exactly one type, such as GeoMatchStatement',
    ),
});

/**
 * The emulator also takes a statement type that it doesn't know, for example a misspelled one, and
 * the rule then matches nothing. One that the rule had before stays.
 */
export function assertKnownStatements(rule: RuleJson, loaded?: RuleJson): void {
  const loadedTypes = new Set(loaded ? statementTypes(loaded.Statement) : []);
  const unknownType = statementTypes(rule.Statement).find(
    (type) => type !== undefined && !STATEMENT_TYPES.has(type) && !loadedTypes.has(type),
  );
  if (unknownType === undefined) return;
  throw Object.assign(new Error(`"${unknownType}" is not a statement type of AWS WAF.`), {
    name: 'WAFInvalidParameterException',
    $metadata: { httpStatusCode: 400 },
  });
}
