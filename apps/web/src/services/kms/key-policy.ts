/**
 * The key policy the console's create wizard writes. The root statement and the Id are captured
 * (step 5 with nothing selected); the administrator and user statements follow AWS's "Default key
 * policy" documentation, under the Sids the console's steps 3 and 4 name.
 */

const ACCOUNT_ROOT = 'arn:aws:iam::000000000000:root';
const POLICY_INDENT = 2;
const POLICY_VERSION = '2012-10-17';
/** The Id of the policies the console's create wizard writes. */
export const CONSOLE_POLICY_ID = 'key-consolepolicy-3';
const ROOT_STATEMENT_SID = 'Enable IAM User Permissions';

export const ADMIN_STATEMENT_SID = 'Allow administration of the key';
export const USE_STATEMENT_SID = 'Allow use of the key';
export const GRANT_STATEMENT_SID = 'Allow attachment of persistent resources';

const ADMIN_ACTIONS = [
  'kms:Create*',
  'kms:Describe*',
  'kms:Enable*',
  'kms:List*',
  'kms:Put*',
  'kms:Update*',
  'kms:Revoke*',
  'kms:Disable*',
  'kms:Get*',
  'kms:Delete*',
  'kms:TagResource',
  'kms:UntagResource',
  'kms:ScheduleKeyDeletion',
  'kms:CancelKeyDeletion',
  'kms:RotateKeyOnDemand',
];
// "Allow key administrators to delete this key." adds exactly these two
const DELETION_ACTIONS = new Set(['kms:ScheduleKeyDeletion', 'kms:CancelKeyDeletion']);
const USE_ACTIONS = [
  'kms:Encrypt',
  'kms:Decrypt',
  'kms:ReEncrypt*',
  'kms:GenerateDataKey*',
  'kms:DescribeKey',
];
const GRANT_ACTIONS = ['kms:CreateGrant', 'kms:ListGrants', 'kms:RevokeGrant'];

export interface KeyPolicyChoices {
  administratorArns: readonly string[];
  userArns: readonly string[];
  allowAdministratorsToDelete: boolean;
}

/** One principal as a plain string, several as a list, as the console writes them. */
function principalOf(arns: readonly string[]): { AWS: string | string[] } {
  return { AWS: arns.length === 1 ? (arns[0] ?? '') : [...arns] };
}

/** The policy's Id is kept when the key page rewrites a policy; null leaves it out. */
export function buildKeyPolicy(
  choices: KeyPolicyChoices,
  policyId: string | null = CONSOLE_POLICY_ID,
): string {
  const statements: Record<string, unknown>[] = [
    {
      Sid: ROOT_STATEMENT_SID,
      Effect: 'Allow',
      Principal: { AWS: ACCOUNT_ROOT },
      Action: 'kms:*',
      Resource: '*',
    },
  ];
  if (choices.administratorArns.length > 0) {
    statements.push({
      Sid: ADMIN_STATEMENT_SID,
      Effect: 'Allow',
      Principal: principalOf(choices.administratorArns),
      Action: ADMIN_ACTIONS.filter(
        (action) => choices.allowAdministratorsToDelete || !DELETION_ACTIONS.has(action),
      ),
      Resource: '*',
    });
  }
  if (choices.userArns.length > 0) {
    statements.push(
      {
        Sid: USE_STATEMENT_SID,
        Effect: 'Allow',
        Principal: principalOf(choices.userArns),
        Action: USE_ACTIONS,
        Resource: '*',
      },
      {
        Sid: GRANT_STATEMENT_SID,
        Effect: 'Allow',
        Principal: principalOf(choices.userArns),
        Action: GRANT_ACTIONS,
        Resource: '*',
        Condition: { Bool: { 'kms:GrantIsForAWSResource': true } },
      },
    );
  }
  return JSON.stringify(
    {
      ...(policyId === null ? {} : { Id: policyId }),
      Version: POLICY_VERSION,
      Statement: statements,
    },
    null,
    POLICY_INDENT,
  );
}

/** The key page's default view of a policy: the choices and the Id to write it back with. */
export interface DefaultKeyPolicy extends KeyPolicyChoices {
  policyId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSON with sorted object keys, so two policies compare whatever order KMS keeps. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (isRecord(value)) {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function principalArns(statement: Record<string, unknown> | undefined): string[] {
  const principal = statement?.Principal;
  if (!isRecord(principal)) return [];
  const arns = principal.AWS;
  if (typeof arns === 'string') return [arns];
  return Array.isArray(arns) ? arns.filter((arn): arn is string => typeof arn === 'string') : [];
}

/**
 * The choices behind a policy that the console's default view can show, or null when the policy
 * has anything the wizard would not write, such as an edited statement or another principal type.
 */
export function readDefaultKeyPolicy(policy: string): DefaultKeyPolicy | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(policy);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.Statement)) return null;
  const statements = parsed.Statement.filter(isRecord);
  const bySid = (sid: string) => statements.find((statement) => statement.Sid === sid);
  const adminStatement = bySid(ADMIN_STATEMENT_SID);
  const adminActions = Array.isArray(adminStatement?.Action) ? adminStatement.Action : [];
  const policyId = typeof parsed.Id === 'string' ? parsed.Id : null;
  const choices: DefaultKeyPolicy = {
    administratorArns: principalArns(adminStatement),
    userArns: principalArns(bySid(USE_STATEMENT_SID)),
    // With no administrators the console's default, checked, applies to the next ones added
    allowAdministratorsToDelete:
      adminStatement === undefined || adminActions.includes('kms:ScheduleKeyDeletion'),
    policyId,
  };
  const rebuilt: unknown = JSON.parse(buildKeyPolicy(choices, policyId));
  return canonicalJson(rebuilt) === canonicalJson(parsed) ? choices : null;
}

/** Policies come back re-formatted by the emulator; show them with the console's 2-space indent. */
export function indentPolicy(policy: string): string {
  try {
    return JSON.stringify(JSON.parse(policy), null, POLICY_INDENT);
  } catch {
    return policy;
  }
}

/** The message for invalid policy JSON, or null when it is a JSON object. */
export function policyJsonError(text: string): string | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? null
      : 'The policy must be a JSON object.';
  } catch {
    return 'The policy is not valid JSON.';
  }
}
