import { isSameValue } from '../../utils/changed-fields';
import { parseExactJson } from '../../utils/json';
import {
  readStatement,
  splitConditionValues,
  type VisualStatement,
  writeStatement,
} from '../iam/policy-visual/policy-visual-model';

const POLICY_VERSION = '2012-10-17';
const JSON_INDENT = 2;
export const SECRETS_MANAGER_PREFIX = 'secretsmanager';

export type PrincipalType = 'AWS' | 'Service' | 'Federated';
export const PRINCIPAL_TYPE_OPTIONS: ReadonlyArray<{ value: PrincipalType; label: string }> = [
  { value: 'AWS', label: 'AWS account, user or role' },
  { value: 'Service', label: 'AWS service' },
  { value: 'Federated', label: 'Federated users' },
];

export interface PrincipalDraft {
  type: PrincipalType;
  value: string;
}

/** One statement in the "Edit statement" panel: IAM's visual statement, and who it is about. */
export interface StatementDraft {
  principals: PrincipalDraft[];
  statement: VisualStatement;
}

type JsonObject = Record<string, unknown>;

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toList(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function parsePolicy(policyText: string): JsonObject | null {
  try {
    const policy: unknown = policyText.trim() ? parseExactJson(policyText) : {};
    return isRecord(policy) ? policy : null;
  } catch {
    return null;
  }
}

/** The statements of a policy text, or null when it is not a JSON object. */
export function readStatements(policyText: string): unknown[] | null {
  const policy = parsePolicy(policyText);
  return policy && toList(policy.Statement);
}

function sidOf(statement: unknown): string | null {
  return isRecord(statement) && typeof statement.Sid === 'string' && statement.Sid !== ''
    ? statement.Sid
    : null;
}

/** The statement's Sid, or its place in the policy. */
export function statementLabel(statement: unknown, index: number): string {
  return sidOf(statement) ?? `Statement ${index + 1}`;
}

function withStatements(policyText: string, statements: unknown[]): string {
  const policy = { Version: POLICY_VERSION, ...parsePolicy(policyText), Statement: statements };
  return JSON.stringify(policy, null, JSON_INDENT);
}

/** Adds a statement for this secret that still needs its principal and its actions. */
export function addStatement(policyText: string): string {
  const statements = readStatements(policyText) ?? [];
  const sids = new Set(statements.map(sidOf));
  let number = statements.length + 1;
  while (sids.has(`Statement${number}`)) number += 1;
  const statement = {
    Sid: `Statement${number}`,
    Effect: 'Allow',
    Principal: {},
    Action: [],
    Resource: '*',
  };
  return withStatements(policyText, [...statements, statement]);
}

export function removeStatement(policyText: string, index: number): string {
  const statements = readStatements(policyText) ?? [];
  return withStatements(
    policyText,
    statements.filter((_statement, statementIndex) => statementIndex !== index),
  );
}

function readPrincipals(principal: unknown): PrincipalDraft[] | null {
  if (principal === '*') return [{ type: 'AWS', value: '*' }];
  if (principal === undefined) return [];
  if (!isRecord(principal)) return null;
  const principals: PrincipalDraft[] = [];
  for (const [type, values] of Object.entries(principal)) {
    const known = PRINCIPAL_TYPE_OPTIONS.find((option) => option.value === type);
    if (!known) return null;
    for (const value of toList(values)) {
      if (typeof value !== 'string') return null;
      principals.push({ type: known.value, value });
    }
  }
  return principals;
}

function writePrincipals(principals: readonly PrincipalDraft[]): JsonObject {
  const entries = PRINCIPAL_TYPE_OPTIONS.map(({ value: type }) => {
    const values = principals
      .filter((principal) => principal.type === type)
      .map((principal) => principal.value.trim())
      .filter(Boolean);
    return [type, values.length === 1 ? values[0] : values] as const;
  });
  return Object.fromEntries(entries.filter(([, values]) => values?.length));
}

/** The form writes the values of a condition separated by commas, so it can't hold these. */
function hasUnwritableValue(condition: unknown): boolean {
  if (!isRecord(condition)) return false;
  return Object.values(condition)
    .filter(isRecord)
    .flatMap((keys) => Object.values(keys).flatMap(toList))
    .some((value) => typeof value === 'string' && splitConditionValues(value)[0] !== value);
}

/** Reads a statement for the form, or says why it can be edited in JSON only. */
export function readStatementDraft(stored: unknown): StatementDraft | string {
  if (!isRecord(stored)) return 'it is not an object';
  const { Principal: principal, ...rest } = stored;
  const principals = readPrincipals(principal);
  if (principals === null) return 'it has a type of principal that this form does not offer';
  if (hasUnwritableValue(rest.Condition)) {
    return 'a value of its condition is empty, has commas, or starts or ends with a space';
  }
  const statement = readStatement(rest);
  if (statement.kind === 'raw') return statement.reason;
  return {
    principals,
    statement: { ...statement, service: statement.service || SECRETS_MANAGER_PREFIX },
  };
}

/** Rows that are not filled in yet stay in the form: Secrets Manager would store such a condition. */
function writeDraft({ principals, statement }: StatementDraft): JsonObject {
  const filled: VisualStatement = {
    ...statement,
    resources: statement.resources.map((arn) => arn.trim()).filter(Boolean),
    conditions: statement.conditions
      .map((condition) => ({ ...condition, key: condition.key.trim() }))
      .filter(({ key, values }) => key !== '' && splitConditionValues(values).length > 0),
  };
  return { ...(writeStatement(filled) as JsonObject), Principal: writePrincipals(principals) };
}

/**
 * Writes what the user changed in a statement into the policy. The other parts keep the way they
 * are written, for example a single action as text instead of a list.
 */
export function changeStatement(
  policyText: string,
  index: number,
  before: StatementDraft,
  after: StatementDraft,
): string {
  const [writtenBefore, writtenAfter] = [writeDraft(before), writeDraft(after)];
  const changedKeys = [...Object.keys({ ...writtenBefore, ...writtenAfter })].filter(
    (key) => !isSameValue(writtenBefore[key], writtenAfter[key]),
  );
  if (changedKeys.length === 0) return policyText;
  const statements = (readStatements(policyText) ?? []).map((statement, statementIndex) => {
    if (statementIndex !== index || !isRecord(statement)) return statement;
    const changed = { ...statement };
    for (const key of changedKeys) {
      if (writtenAfter[key] === undefined) delete changed[key];
      else changed[key] = writtenAfter[key];
    }
    return changed;
  });
  return withStatements(policyText, statements);
}
