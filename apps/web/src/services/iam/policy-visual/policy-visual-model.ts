/**
 * The visual policy editor's view of a policy document. The JSON document stays what is saved:
 * the editor reads it into statements, and every change writes a new document. Statements the
 * editor cannot show are kept as they are.
 */

export type Effect = 'Allow' | 'Deny';

export interface ConditionDraft {
  operator: string;
  key: string;
  /** Values separated by commas, as typed. */
  values: string;
}

export interface VisualStatement {
  kind: 'visual';
  sid?: string;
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

export interface RawStatement {
  kind: 'raw';
  statement: unknown;
  /** Why the visual editor cannot show it, for example "it uses NotAction". */
  reason: string;
}

export type EditorStatement = VisualStatement | RawStatement;

export interface VisualPolicy {
  /** The document's other keys (Version, Id), kept as they are. */
  header: Record<string, unknown>;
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

export const EMPTY_STATEMENT: VisualStatement = {
  kind: 'visual',
  effect: 'Allow',
  service: '',
  allActions: false,
  actions: [],
  allResources: false,
  resources: [],
  conditions: [],
};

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

function readConditions(condition: unknown): ConditionDraft[] | null {
  if (condition === undefined) return [];
  if (!isRecord(condition)) return null;
  const drafts: ConditionDraft[] = [];
  for (const [operator, entries] of Object.entries(condition)) {
    if (!isRecord(entries)) return null;
    for (const [key, value] of Object.entries(entries)) {
      const values = toList(value).map((item) =>
        typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean'
          ? String(item)
          : null,
      );
      if (values.includes(null)) return null;
      drafts.push({ operator, key, values: values.join(', ') });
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
    return actions.includes('*')
      ? 'it allows every action of every service'
      : 'it uses action wildcards';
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
  if (conditions === null) return raw('its condition has nested values');
  return {
    kind: 'visual',
    ...(sid === undefined ? {} : { sid }),
    effect,
    ...actions,
    allResources: resources.includes('*'),
    resources: resources.includes('*') ? [] : resources,
    conditions,
  };
}

/** Reads a policy document, or answers null when it is not a policy the editor can read. */
export function readVisualPolicy(document: string): VisualPolicy | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(document);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const { Statement: statement, ...header } = parsed;
  return { header, statements: toList(statement).map(readStatement) };
}

export function splitConditionValues(values: string): string[] {
  return values
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function toConditionBlock(conditions: ConditionDraft[]): Record<string, Record<string, string[]>> {
  const block: Record<string, Record<string, string[]>> = {};
  for (const { operator, key, values } of conditions) {
    block[operator] = { ...block[operator], [key]: splitConditionValues(values) };
  }
  return block;
}

export function writeStatement(statement: EditorStatement): unknown {
  if (statement.kind === 'raw') return statement.statement;
  const action = statement.allActions
    ? `${statement.service}:*`
    : statement.actions.map((name) => `${statement.service}:${name}`);
  return {
    ...(statement.sid === undefined ? {} : { Sid: statement.sid }),
    Effect: statement.effect,
    Action: action,
    Resource: statement.allResources ? '*' : statement.resources,
    ...(statement.conditions.length > 0
      ? { Condition: toConditionBlock(statement.conditions) }
      : {}),
  };
}

export function writeVisualPolicy(policy: VisualPolicy): string {
  return JSON.stringify(
    { ...policy.header, Statement: policy.statements.map(writeStatement) },
    null,
    DOCUMENT_INDENT,
  );
}

/** What a statement still needs before IAM takes it ("Policy statement must contain actions"). */
export type StatementGap = 'service' | 'actions' | 'action element';

/** The gap of one statement, or null when it names actions. */
export function findStatementGap(statement: EditorStatement): StatementGap | null {
  if (statement.kind === 'visual') {
    if (statement.service === '') return 'service';
    return statement.allActions || statement.actions.length > 0 ? null : 'actions';
  }
  if (!isRecord(statement.statement)) return null;
  const { Action: action, NotAction: notAction } = statement.statement;
  return toList(action).length > 0 || toList(notAction).length > 0 ? null : 'action element';
}

/** The first statement of a document that names no actions, or null. */
export function findFirstStatementGap(
  document: string,
): { index: number; gap: StatementGap } | null {
  const policy = readVisualPolicy(document);
  if (!policy) return null;
  for (const [index, statement] of policy.statements.entries()) {
    const gap = findStatementGap(statement);
    if (gap !== null) return { index, gap };
  }
  return null;
}
