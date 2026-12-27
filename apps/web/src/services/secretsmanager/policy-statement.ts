import { isSameValue } from '../../utils/changed-fields';
import { parseExactJson } from '../../utils/json';
import {
  findStatementGap,
  hasIncompleteRows,
  readStatement,
  type VisualStatement,
  writeStatementList,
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
  storedPrincipal: unknown;
  /** The Principal element with the edits so far. It waits while a row is not complete. */
  principal: unknown;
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
  const policy = parsePolicy(policyText) ?? {};
  const Statement = writeStatementList(statements, policy.Statement);
  return JSON.stringify({ ...policy, Statement }, null, JSON_INDENT);
}

/** Only for a policy without statements: the version changes how the others are read. */
function withVersion(policyText: string): string {
  const policy = parsePolicy(policyText) ?? {};
  if ('Version' in policy || toList(policy.Statement).length > 0) return policyText;
  return JSON.stringify({ Version: POLICY_VERSION, ...policy });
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
  return withStatements(withVersion(policyText), [...statements, statement]);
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

/** The principals of one type, as a single value or a list like before. */
function writePrincipalValues(values: string[], stored: unknown): unknown {
  if (isSameValue(values, toList(stored))) return stored;
  const texts = values.map((value) => (toList(stored).includes(value) ? value : value.trim()));
  return texts.length === 1 && !Array.isArray(stored) ? texts[0] : texts;
}

function writePrincipals(principals: readonly PrincipalDraft[], stored: unknown): unknown {
  if (isSameValue(principals, readPrincipals(stored))) return stored;
  const storedValues = isRecord(stored) ? stored : {};
  const types = new Set([...Object.keys(storedValues), ...principals.map(({ type }) => type)]);
  const entries = [...types].map((type) => {
    const values = principals.filter((item) => item.type === type).map(({ value }) => value);
    const written = writePrincipalValues(values, storedValues[type]);
    // Without its last principal, the type goes away
    return [type, values.length === 0 && written !== storedValues[type] ? undefined : written];
  });
  return Object.fromEntries(entries.filter(([, values]) => values !== undefined));
}

/** What each row of the principals still needs. Stored rows need nothing. */
export function findPrincipalErrors({
  principals,
  storedPrincipal,
}: Pick<StatementDraft, 'principals' | 'storedPrincipal'>): (string | undefined)[] {
  const isStored = isSameValue(principals, readPrincipals(storedPrincipal));
  return principals.map(({ value }) =>
    value.trim() === '' && !isStored ? 'Enter a principal, or remove the row.' : undefined,
  );
}

/** Reads a statement for the form, or says why it can be edited in JSON only. */
export function readStatementDraft(stored: unknown): StatementDraft | string {
  if (!isRecord(stored)) return 'it is not an object';
  const { Principal: principal, ...rest } = stored;
  const principals = readPrincipals(principal);
  if (principals === null) return 'it has a type of principal that this form does not offer';
  const statement = readStatement(rest);
  if (statement.kind === 'raw') return statement.reason;
  return {
    principals,
    storedPrincipal: principal,
    principal,
    statement: { ...statement, service: statement.service || SECRETS_MANAGER_PREFIX },
  };
}

export function changePrincipals(
  draft: StatementDraft,
  principals: PrincipalDraft[],
): StatementDraft {
  const next = { ...draft, principals };
  if (findPrincipalErrors(next).some(Boolean)) return next;
  return { ...next, principal: writePrincipals(principals, draft.storedPrincipal) };
}

/** Whether a row of the form is not in the policy yet, because it is not complete. */
export function isIncomplete(draft: StatementDraft): boolean {
  return findPrincipalErrors(draft).some(Boolean) || hasIncompleteRows(draft.statement);
}

/** Writes a statement of the form into the policy. What was not edited stays as it is. */
export function writeStatementDraft(
  policyText: string,
  index: number,
  { principal, statement }: StatementDraft,
): string {
  const statements = readStatements(policyText) ?? [];
  const current = statements[index];
  if (!isRecord(current)) return policyText;
  const changed = { ...current, ...statement.json };
  // Without rows the policy must not keep a principal that a row wrote before
  if (principal === undefined) delete changed.Principal;
  else changed.Principal = principal;
  if (!('Condition' in statement.json)) delete changed.Condition;
  // The layout of the text stays too when nothing changed
  if (JSON.stringify(changed) === JSON.stringify(current)) return policyText;
  return withStatements(
    policyText,
    statements.map((item, itemIndex) => (itemIndex === index ? changed : item)),
  );
}

const GAP_TEXTS = {
  service: 'choose a service.',
  actions: 'choose at least one action.',
  resources: 'add an ARN, or choose All.',
  'action element': 'add an action.',
} as const;

/** What the statements of a policy still need. Secrets Manager only says "syntax error" then. */
export function findPolicyGaps(policyText: string): string[] {
  return (readStatements(policyText) ?? []).flatMap((stored, index) => {
    const draft = readStatementDraft(stored);
    if (typeof draft === 'string') return [];
    const gap = findStatementGap(draft.statement);
    const texts = [
      ...(draft.principals.length === 0 ? ['add a principal.'] : []),
      ...(gap ? [GAP_TEXTS[gap]] : []),
    ];
    return texts.map((text) => `${statementLabel(stored, index)}: ${text}`);
  });
}
