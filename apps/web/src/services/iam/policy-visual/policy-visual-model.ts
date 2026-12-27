import { isRawJsonNumber, parseExactJson } from '../../../utils/json';

/**
 * The visual policy editor's view of a policy document. The JSON document stays what is saved.
 * Each statement carries its own JSON, and a change in the form writes only the element that was
 * edited, so everything else stays exactly as it is stored. Statements the editor cannot show are
 * kept as they are.
 */

type JsonObject = Record<string, unknown>;

export type Effect = 'Allow' | 'Deny';

export interface ConditionDraft {
  operator: string;
  key: string;
  /** Values separated by commas, as typed. */
  values: string;
  /** The condition as the policy has it. What is not edited is written back exactly like that. */
  stored?: { operator: string; key: string; value: unknown };
}

/** What the form edits in a statement. */
export interface StatementFields {
  effect: Effect;
  /** The service prefix, or '' before a service is chosen. */
  service: string;
  allActions: boolean;
  /** Action names without the prefix. */
  actions: string[];
  allResources: boolean;
  resources: string[];
  conditions: ConditionDraft[];
}

export interface VisualStatement extends StatementFields {
  kind: 'visual';
  /** The statement that the form was filled from. */
  stored: JsonObject;
  /**
   * The statement with the edits so far. Resources and conditions keep their last complete state
   * while a row is not complete, so the JSON never loses one on the way.
   */
  json: JsonObject;
}

export interface RawStatement {
  kind: 'raw';
  statement: unknown;
  /** Why the visual editor cannot show it, for example "it uses NotAction". */
  reason: string;
}

export type EditorStatement = VisualStatement | RawStatement;

export interface VisualPolicy {
  /** The document that was read. Its other keys (Version, Id) are kept as they are. */
  document: JsonObject;
  statements: EditorStatement[];
}

export const CONDITION_OPERATORS = [
  'StringEquals',
  'StringNotEquals',
  'StringEqualsIgnoreCase',
  'StringNotEqualsIgnoreCase',
  'StringLike',
  'StringNotLike',
  'NumericEquals',
  'NumericNotEquals',
  'NumericLessThan',
  'NumericLessThanEquals',
  'NumericGreaterThan',
  'NumericGreaterThanEquals',
  'DateEquals',
  'DateNotEquals',
  'DateLessThan',
  'DateLessThanEquals',
  'DateGreaterThan',
  'DateGreaterThanEquals',
  'Bool',
  'BinaryEquals',
  'IpAddress',
  'NotIpAddress',
  'ArnEquals',
  'ArnLike',
  'ArnNotEquals',
  'ArnNotLike',
  'Null',
];

const VISUAL_KEYS = new Set(['Sid', 'Effect', 'Action', 'Resource', 'Condition']);
const SERVICE_ACTION = /^([a-z0-9-]+):([A-Za-z0-9]+|\*)$/;
const DOCUMENT_INDENT = '\t';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toList(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function isStringList(values: unknown[]): values is string[] {
  return values.every((value) => typeof value === 'string');
}

function isSameList(first: readonly unknown[], second: readonly unknown[]): boolean {
  return first.length === second.length && first.every((item, index) => item === second[index]);
}

export function splitConditionValues(values: string): string[] {
  return values
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

/** One value of a condition as the form shows it, or null for a list or an object. */
function conditionItemText(item: unknown): string | null {
  if (isRawJsonNumber(item)) return item.rawJSON;
  return typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean'
    ? String(item)
    : null;
}

function conditionText(value: unknown): string {
  return toList(value).map(conditionItemText).join(', ');
}

/** Why the form can't show the values of a condition key, or null. */
function conditionValueProblem(value: unknown): string | null {
  const texts = toList(value).map(conditionItemText);
  if (texts.includes(null)) return 'its condition has nested values';
  const text = conditionText(value);
  // An empty value or list shows as an empty field, which keeps it
  if (text === '' || isSameList(splitConditionValues(text), texts)) return null;
  return texts.includes('')
    ? 'one of several values of its condition is empty'
    : 'a value of its condition has a comma, or a space at its start or end';
}

/** The rows of a condition, or why the form cannot show it. */
function readConditions(condition: unknown): ConditionDraft[] | string {
  if (condition === undefined) return [];
  if (!isRecord(condition)) return 'its condition is not an object';
  const drafts: ConditionDraft[] = [];
  for (const [operator, entries] of Object.entries(condition)) {
    if (!isRecord(entries)) return 'its condition has an operator without keys';
    if (Object.keys(entries).length === 0) return 'its condition has an operator without keys';
    for (const [key, value] of Object.entries(entries)) {
      const problem = conditionValueProblem(value);
      if (problem) return problem;
      const stored = { operator, key, value };
      drafts.push({ operator, key, values: conditionText(value), stored });
    }
  }
  return drafts;
}

function readActions(
  action: unknown,
): Pick<VisualStatement, 'service' | 'allActions' | 'actions'> | string {
  const actions = toList(action);
  if (!isStringList(actions)) return 'its actions are not text';
  if (actions.length === 0) return { service: '', allActions: false, actions: [] };
  const parsed = actions.map((name) => SERVICE_ACTION.exec(name));
  if (parsed.some((match) => match === null)) {
    if (actions.includes('*')) return 'it allows every action of every service';
    return actions.some((name) => /[*?]/.test(name))
      ? 'it uses action wildcards'
      : 'one of its actions is not written as service:Action';
  }
  const services = new Set(parsed.map((match) => match?.[1]));
  if (services.size > 1) return 'it names actions of several services';
  const service = parsed[0]?.[1] ?? '';
  const names = parsed.map((match) => match?.[2] ?? '');
  if (names.includes('*')) return { service, allActions: true, actions: [] };
  return { service, allActions: false, actions: [...new Set(names)] };
}

/** Reads one statement, or says why the visual editor cannot show it. */
export function readStatement(statement: unknown): EditorStatement {
  const raw = (reason: string): RawStatement => ({ kind: 'raw', statement, reason });
  if (!isRecord(statement)) return raw('it is not an object');
  const otherKeys = Object.keys(statement).filter((key) => !VISUAL_KEYS.has(key));
  if (otherKeys.length > 0) return raw(`it uses ${otherKeys.join(', ')}`);
  const { Sid: sid, Effect: effect, Action: action, Resource: resource } = statement;
  if (sid !== undefined && typeof sid !== 'string') return raw('its Sid is not text');
  if (effect !== 'Allow' && effect !== 'Deny') return raw('its Effect is not Allow or Deny');
  const actions = readActions(action);
  if (typeof actions === 'string') return raw(actions);
  const resources = toList(resource);
  if (!isStringList(resources)) return raw('its resources are not text');
  const conditions = readConditions(statement.Condition);
  if (typeof conditions === 'string') return raw(conditions);
  return {
    kind: 'visual',
    stored: statement,
    json: statement,
    effect,
    ...actions,
    allResources: resources.includes('*'),
    resources: resources.includes('*') ? [] : resources,
    conditions,
  };
}

/** Adds a statement for the form, which asks for everything that it needs. */
export function createStatement(): EditorStatement {
  return readStatement({ Effect: 'Allow', Action: [], Resource: [] });
}

/** Reads a policy document, or answers null when it is not a policy the editor can read. */
export function readVisualPolicy(document: string): VisualPolicy | null {
  let parsed: unknown;
  try {
    parsed = parseExactJson(document);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  return { document: parsed, statements: toList(parsed.Statement).map(readStatement) };
}

/** A list of texts in the form that the policy has: a single value may stand without a list. */
function writeTexts(texts: string[], stored: unknown): unknown {
  if (isSameList(texts, toList(stored))) return stored;
  return texts.length === 1 && typeof stored === 'string' ? texts[0] : texts;
}

function actionTexts({ service, allActions, actions }: StatementFields): string[] {
  return allActions ? [`${service}:*`] : actions.map((name) => `${service}:${name}`);
}

function hasStoredKey({ key, stored }: ConditionDraft): boolean {
  return stored !== undefined && key === stored.key;
}

function hasStoredValue({ values, stored }: ConditionDraft): boolean {
  return stored !== undefined && values === conditionText(stored.value);
}

function writtenKey(condition: ConditionDraft): string {
  return hasStoredKey(condition) ? condition.key : condition.key.trim();
}

function writtenValue(condition: ConditionDraft): unknown {
  const { values, stored } = condition;
  const texts = splitConditionValues(values);
  if (stored === undefined) return texts;
  if (hasStoredValue(condition)) return stored.value;
  // The values that stay keep their type, such as a number or true
  const storedItems = [...toList(stored.value)];
  const items = texts.map((text) => {
    const index = storedItems.findIndex((item) => conditionItemText(item) === text);
    return index === -1 ? text : storedItems.splice(index, 1)[0];
  });
  return items.length === 1 && !Array.isArray(stored.value) ? items[0] : items;
}

function writeConditions(conditions: readonly ConditionDraft[]): JsonObject {
  const block = new Map<string, Map<string, unknown>>();
  for (const condition of conditions) {
    const entries = block.get(condition.operator) ?? new Map<string, unknown>();
    entries.set(writtenKey(condition), writtenValue(condition));
    block.set(condition.operator, entries);
  }
  return Object.fromEntries(
    [...block].map(([operator, entries]) => [operator, Object.fromEntries(entries)]),
  );
}

export interface ConditionErrors {
  /** The operator and key of an earlier row, of which a policy can hold only one. */
  duplicate?: string;
  key?: string;
  operator?: string;
  values?: string;
}

/** What each condition row still needs. A row that was not edited needs nothing. */
export function findConditionErrors(conditions: readonly ConditionDraft[]): ConditionErrors[] {
  const names = conditions.map((condition) =>
    JSON.stringify([condition.operator, writtenKey(condition)]),
  );
  return conditions.map((condition, index) => ({
    ...(writtenKey(condition) !== '' &&
      names.indexOf(names[index] ?? '') < index && {
        duplicate:
          'Another condition has this operator and key already. Enter all values there, or change this one.',
      }),
    ...(writtenKey(condition) === '' &&
      !hasStoredKey(condition) && { key: 'Enter a condition key.' }),
    ...(condition.operator === '' &&
      condition.stored?.operator !== '' && { operator: 'Choose an operator.' }),
    ...(splitConditionValues(condition.values).length === 0 &&
      !hasStoredValue(condition) && {
        values: 'Enter a value, or remove the condition.',
      }),
  }));
}

/** What each ARN row still needs, in the order of the rows. */
export function findResourceErrors({
  allResources,
  resources,
  stored,
}: VisualStatement): (string | undefined)[] {
  // With "All" the rows are hidden, and not part of the policy
  if (allResources) return [];
  const isStored = isSameList(resources, toList(stored.Resource));
  return resources.map((arn) =>
    arn.trim() === '' && !isStored ? 'Enter an ARN, or remove the row.' : undefined,
  );
}

function hasConditionErrors(conditions: readonly ConditionDraft[]): boolean {
  return findConditionErrors(conditions).some((errors) => Object.keys(errors).length > 0);
}

function hasResourceErrors(statement: VisualStatement): boolean {
  return findResourceErrors(statement).some(Boolean);
}

/** Whether a row of the form is not in the statement's JSON yet, because it is not complete. */
export function hasIncompleteRows(statement: EditorStatement): boolean {
  if (statement.kind === 'raw') return false;
  return hasResourceErrors(statement) || hasConditionErrors(statement.conditions);
}

/** Changes fields of a statement, and in its JSON only the elements of these fields. */
export function changeStatement(
  statement: VisualStatement,
  changes: Partial<StatementFields>,
): VisualStatement {
  const next = { ...statement, ...changes };
  const { stored } = statement;
  const json = { ...statement.json };
  if (changes.effect) json.Effect = changes.effect;
  if (!isSameList(actionTexts(next), actionTexts(statement))) {
    json.Action = writeTexts(actionTexts(next), stored.Action);
  }
  if ((changes.resources || changes.allResources !== undefined) && !hasResourceErrors(next)) {
    const texts = next.allResources
      ? ['*']
      : next.resources.map((arn) => (toList(stored.Resource).includes(arn) ? arn : arn.trim()));
    json.Resource = writeTexts(texts, stored.Resource);
  }
  if (changes.conditions && !hasConditionErrors(changes.conditions)) {
    if (changes.conditions.length > 0) json.Condition = writeConditions(changes.conditions);
    else delete json.Condition;
  }
  return { ...next, json };
}

export function writeStatement(statement: EditorStatement): unknown {
  return statement.kind === 'raw' ? statement.statement : statement.json;
}

/** The statements in the form that the policy has: a single one may stand without a list. */
export function writeStatementList(statements: unknown[], stored: unknown): unknown {
  return isRecord(stored) && statements.length === 1 ? statements[0] : statements;
}

export function writeVisualPolicy({ document, statements }: VisualPolicy): string {
  const Statement = writeStatementList(statements.map(writeStatement), document.Statement);
  return JSON.stringify({ ...document, Statement }, null, DOCUMENT_INDENT);
}

/** What a statement still needs before IAM takes it ("Policy statement must contain actions"). */
export type StatementGap = 'service' | 'actions' | 'resources' | 'action element';

/** The first gap of one statement, or null when it names actions and resources. */
export function findStatementGap(statement: EditorStatement): StatementGap | null {
  if (statement.kind === 'visual') {
    if (statement.service === '') return 'service';
    if (!statement.allActions && statement.actions.length === 0) return 'actions';
    return statement.allResources || statement.resources.length > 0 ? null : 'resources';
  }
  if (!isRecord(statement.statement)) return null;
  const { Action: action, NotAction: notAction } = statement.statement;
  return toList(action).length > 0 || toList(notAction).length > 0 ? null : 'action element';
}

/** The first statement that names no actions or no resources, or null. */
export function findFirstStatementGap(
  statements: readonly EditorStatement[],
): { index: number; gap: StatementGap } | null {
  for (const [index, statement] of statements.entries()) {
    const gap = findStatementGap(statement);
    if (gap !== null) return { index, gap };
  }
  return null;
}
