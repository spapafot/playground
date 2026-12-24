import {
  AddPermissionCommand,
  GetPolicyCommand,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { apiError, getConfiguration, isAwsError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

export type PermissionPrincipalType = 'service' | 'account';

/** A statement in the terms of the Add permissions form, which can add it again unchanged. */
export interface EditablePermission {
  principalType: PermissionPrincipalType;
  /** A service principal, or an account root or IAM ARN as Lambda stores account IDs. */
  principal: string;
  action: string;
  sourceArn: string | null;
  sourceAccount: string | null;
}

export interface PolicyStatement {
  sid: string;
  effect: string;
  principal: string;
  action: string;
  resource: string;
  /** The Condition block as JSON text, or null. */
  condition: string | null;
  /** Null when the statement holds more than the Add permissions form can add again. */
  editable: EditablePermission | null;
}

export interface FunctionPolicy {
  /** The policy document as returned by GetPolicy, or null when the policy is empty. */
  document: string | null;
  statements: PolicyStatement[];
  revisionId: string | null;
}

/** One AddPermission call; the statement ID comes from the route when a statement is edited. */
export interface PermissionFields {
  principal: string;
  action: string;
  sourceArn?: string;
  sourceAccount?: string;
}

export interface ReplacePermissionInput extends PermissionFields {
  /** The statement as the form opened with it. */
  loaded?: EditablePermission;
}

export interface AddPermissionInput extends PermissionFields {
  statementId: string;
}

function principalText(principal: unknown): string {
  if (typeof principal === 'string') return principal;
  if (typeof principal !== 'object' || principal === null) return '';
  return Object.values(principal)
    .flatMap((value: unknown) => (Array.isArray(value) ? value : [value]))
    .map(String)
    .join(', ');
}

function listText(value: unknown): string {
  return Array.isArray(value) ? value.map(String).join(', ') : String(value ?? '');
}

interface RawStatement {
  Sid?: unknown;
  Effect?: unknown;
  Principal?: unknown;
  Action?: unknown;
  Resource?: unknown;
  Condition?: unknown;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The single string value of a one-key object, such as {"Service": "sns.amazonaws.com"}. */
function onlyEntry(value: unknown): [string, string] | null {
  if (!isPlainObject(value)) return null;
  const entries = Object.entries(value);
  const [entry] = entries;
  if (entries.length !== 1 || !entry || typeof entry[1] !== 'string') return null;
  return [entry[0], entry[1]];
}

const PRINCIPAL_TYPES = new Map<string, PermissionPrincipalType>([
  ['Service', 'service'],
  ['AWS', 'account'],
]);

// The only action Add permissions offers, so the only one an edit can keep
const INVOKE_ACTION = 'lambda:InvokeFunction';

const SOURCE_ARN_OPERATORS = new Set(['ArnLike', 'ArnEquals']);

const SOURCE_ARN_KEY = 'AWS:SourceArn';

const SOURCE_ACCOUNT_OPERATOR = 'StringEquals';

const SOURCE_ACCOUNT_KEY = 'AWS:SourceAccount';

/**
 * Reads the conditions AddPermission writes for SourceArn and SourceAccount. Any other
 * condition makes the statement one the form cannot add again, so it answers null.
 */
function readSourceConditions(
  condition: unknown,
): { sourceArn: string | null; sourceAccount: string | null } | null {
  const sources = { sourceArn: null as string | null, sourceAccount: null as string | null };
  if (condition === undefined) return sources;
  if (!isPlainObject(condition)) return null;
  for (const [operator, block] of Object.entries(condition)) {
    const entry = onlyEntry(block);
    if (!entry) return null;
    const [key, value] = entry;
    if (SOURCE_ARN_OPERATORS.has(operator) && key === SOURCE_ARN_KEY && !sources.sourceArn) {
      sources.sourceArn = value;
    } else if (operator === SOURCE_ACCOUNT_OPERATOR && key === SOURCE_ACCOUNT_KEY) {
      sources.sourceAccount = value;
    } else {
      return null;
    }
  }
  return sources;
}

function toEditablePermission(statement: RawStatement): EditablePermission | null {
  const principal = onlyEntry(statement.Principal);
  const principalType = principal ? PRINCIPAL_TYPES.get(principal[0]) : undefined;
  if (!principal || !principalType) return null;
  if (statement.Effect !== 'Allow' || statement.Action !== INVOKE_ACTION) return null;
  const sources = readSourceConditions(statement.Condition);
  if (!sources) return null;
  return { principalType, principal: principal[1], action: INVOKE_ACTION, ...sources };
}

function toPolicyStatement(statement: RawStatement): PolicyStatement {
  return {
    sid: String(statement.Sid ?? ''),
    effect: String(statement.Effect ?? ''),
    principal: principalText(statement.Principal),
    action: listText(statement.Action),
    resource: listText(statement.Resource),
    condition: statement.Condition ? JSON.stringify(statement.Condition) : null,
    editable: toEditablePermission(statement),
  };
}

export function toPolicyStatements(document: string): PolicyStatement[] {
  const parsed = JSON.parse(document) as { Statement?: RawStatement | RawStatement[] };
  const statements = Array.isArray(parsed.Statement)
    ? parsed.Statement
    : parsed.Statement
      ? [parsed.Statement]
      : [];
  return statements.map(toPolicyStatement);
}

export async function getPolicy(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<FunctionPolicy> {
  try {
    const response = await context
      .lambda()
      .send(new GetPolicyCommand({ FunctionName: functionName, Qualifier: qualifier }));
    const document = response.Policy ?? null;
    return {
      document,
      statements: document ? toPolicyStatements(document) : [],
      revisionId: response.RevisionId ?? null,
    };
  } catch (error) {
    // GetPolicy answers 404 for a function whose resource-based policy is empty
    if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
    await getConfiguration(context, functionName, qualifier);
    return { document: null, statements: [], revisionId: null };
  }
}

export async function removePermission(
  context: LambdaContext,
  functionName: string,
  statementId: string,
): Promise<void> {
  await context
    .lambda()
    .send(new RemovePermissionCommand({ FunctionName: functionName, StatementId: statementId }));
}

/**
 * Adds one resource-based policy statement as the user entered it. Unlike the shared
 * grantInvokePermission, a taken statement ID is not swallowed: it answers 409.
 */
export async function addPermission(
  context: LambdaContext,
  functionName: string,
  input: AddPermissionInput,
): Promise<PolicyStatement> {
  const response = await context.lambda().send(
    new AddPermissionCommand({
      FunctionName: functionName,
      StatementId: input.statementId,
      Action: input.action,
      Principal: input.principal,
      SourceArn: input.sourceArn,
      SourceAccount: input.sourceAccount,
    }),
  );
  if (response.Statement) {
    return toPolicyStatement(JSON.parse(response.Statement) as RawStatement);
  }
  const { statements } = await getPolicy(context, functionName);
  const added = statements.find((statement) => statement.sid === input.statementId);
  if (!added) {
    throw apiError('ResourceNotFoundException', 404, 'The added statement is missing.');
  }
  return added;
}

/**
 * Lambda cannot change a statement, so an edit removes it and adds it again under the same
 * ID. Only statements the form can rebuild are edited, so a refused change puts the old one
 * back instead of losing it.
 */
export async function replacePermission(
  context: LambdaContext,
  functionName: string,
  statementId: string,
  { loaded, ...fields }: ReplacePermissionInput,
): Promise<PolicyStatement> {
  const { statements } = await getPolicy(context, functionName);
  const existing = statements.find((statement) => statement.sid === statementId)?.editable;
  if (existing === undefined) {
    throw apiError(
      'ResourceNotFoundException',
      404,
      `Statement ${statementId} is not found in resource policy.`,
    );
  }
  if (existing === null) {
    throw apiError(
      'StatementNotEditable',
      400,
      `Statement ${statementId} has settings that Add permissions cannot set. Delete it and add a new one instead.`,
    );
  }
  assertLoadedState(`Statement ${statementId}`, loaded, existing);
  return withReportedRollback(
    `Statement ${statementId} is no longer in the policy, because the old one could not be put back.`,
    async (onFailure) => {
      await removePermission(context, functionName, statementId);
      onFailure(() =>
        addPermission(context, functionName, {
          statementId,
          principal: existing.principal,
          action: existing.action,
          sourceArn: existing.sourceArn ?? undefined,
          sourceAccount: existing.sourceAccount ?? undefined,
        }),
      );
      return addPermission(context, functionName, { ...fields, statementId });
    },
  );
}
