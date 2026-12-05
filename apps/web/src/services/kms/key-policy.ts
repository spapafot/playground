/**
 * The key policy the console's create wizard writes. The root statement and the Id are captured
 * (step 5 with nothing selected); the administrator and user statements follow AWS's "Default key
 * policy" documentation, under the Sids the console's steps 3 and 4 name.
 */

const ACCOUNT_ROOT = 'arn:aws:iam::000000000000:root';
const POLICY_INDENT = 2;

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

export function buildKeyPolicy(choices: KeyPolicyChoices): string {
  const statements: Record<string, unknown>[] = [
    {
      Sid: 'Enable IAM User Permissions',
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
    { Id: 'key-consolepolicy-3', Version: '2012-10-17', Statement: statements },
    null,
    POLICY_INDENT,
  );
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
