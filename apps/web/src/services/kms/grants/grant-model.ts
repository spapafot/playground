import type { TagDraft } from '../../../utils/tags';
import type { CreateGrantInput, Grant, KeySummary } from '../kms-types';

/** The operations KMS allows in a grant, by the key's usage (probed against the emulator). */
const GRANT_ADMIN_OPERATIONS = ['CreateGrant', 'DescribeKey', 'RetireGrant'];
const SYMMETRIC_ENCRYPTION_OPERATIONS = [
  'Decrypt',
  'Encrypt',
  'GenerateDataKey',
  'GenerateDataKeyPair',
  'GenerateDataKeyPairWithoutPlaintext',
  'GenerateDataKeyWithoutPlaintext',
  'ReEncryptFrom',
  'ReEncryptTo',
];
const OPERATIONS_BY_USAGE: Record<string, readonly string[]> = {
  ENCRYPT_DECRYPT: ['Decrypt', 'Encrypt', 'GetPublicKey', 'ReEncryptFrom', 'ReEncryptTo'],
  SIGN_VERIFY: ['GetPublicKey', 'Sign', 'Verify'],
  GENERATE_VERIFY_MAC: ['GenerateMac', 'VerifyMac'],
  KEY_AGREEMENT: ['DeriveSharedSecret', 'GetPublicKey'],
  ENCAPSULATE_DECAPSULATE: ['Decapsulate', 'Encapsulate', 'GetPublicKey'],
};

const MAX_GRANT_NAME_LENGTH = 256;
const GRANT_NAME_PATTERN = /^[a-zA-Z0-9:/_-]+$/;
const PRINCIPAL_ARN_PATTERN = /^arn:aws:(iam|sts)::\d{12}:\S+$/;

type GrantKey = Pick<KeySummary, 'keySpec' | 'keyUsage'>;

export function grantOperationsFor(key: GrantKey): readonly string[] {
  const keyOperations =
    key.keySpec === 'SYMMETRIC_DEFAULT'
      ? SYMMETRIC_ENCRYPTION_OPERATIONS
      : (OPERATIONS_BY_USAGE[key.keyUsage] ?? []);
  return [...keyOperations, ...GRANT_ADMIN_OPERATIONS].sort();
}

/** Encryption context constraints only mean something for symmetric encryption keys. */
export function takesEncryptionContext(key: GrantKey): boolean {
  return key.keySpec === 'SYMMETRIC_DEFAULT';
}

export type ConstraintType = 'none' | 'equals' | 'subset';

export interface GrantDraft {
  granteePrincipal: string;
  operations: string[];
  retiringPrincipal: string;
  name: string;
  constraintType: ConstraintType;
  encryptionContext: TagDraft[];
}

export function emptyGrantDraft(): GrantDraft {
  return {
    granteePrincipal: '',
    operations: [],
    retiringPrincipal: '',
    name: '',
    constraintType: 'none',
    encryptionContext: [],
  };
}

export interface GrantErrors {
  granteePrincipal: string | null;
  operations: string | null;
  retiringPrincipal: string | null;
  name: string | null;
  encryptionContext: Array<string | null>;
}

function principalError(arn: string, required: boolean): string | null {
  if (!arn) return required ? 'Enter the grantee principal.' : null;
  return PRINCIPAL_ARN_PATTERN.test(arn)
    ? null
    : 'Enter the ARN of an IAM user, an IAM role or an AWS account.';
}

function contextErrors(rows: TagDraft[]): Array<string | null> {
  return rows.map((row, index) => {
    const key = row.key.trim();
    if (!key) return 'Enter a key.';
    const repeated = rows.some(
      (other, otherIndex) => otherIndex < index && other.key.trim() === key,
    );
    return repeated ? 'Keys must be unique.' : null;
  });
}

export function validateGrant(draft: GrantDraft): GrantErrors {
  const name = draft.name.trim();
  let nameError: string | null = null;
  if (name.length > MAX_GRANT_NAME_LENGTH) {
    nameError = `Use ${MAX_GRANT_NAME_LENGTH} characters or fewer.`;
  } else if (name && !GRANT_NAME_PATTERN.test(name)) {
    nameError = 'Use only letters, numbers, colons (:), slashes (/), _ and -.';
  }
  return {
    granteePrincipal: principalError(draft.granteePrincipal.trim(), true),
    operations: draft.operations.length === 0 ? 'Choose at least one operation.' : null,
    retiringPrincipal: principalError(draft.retiringPrincipal.trim(), false),
    name: nameError,
    encryptionContext:
      draft.constraintType === 'none' ? [] : contextErrors(draft.encryptionContext),
  };
}

export function hasGrantErrors(errors: GrantErrors): boolean {
  return (
    [errors.granteePrincipal, errors.operations, errors.retiringPrincipal, errors.name].some(
      (message) => message !== null,
    ) || errors.encryptionContext.some((message) => message !== null)
  );
}

export function buildCreateGrantInput(draft: GrantDraft): CreateGrantInput {
  const context = Object.fromEntries(
    draft.encryptionContext.map((row) => [row.key.trim(), row.value]),
  );
  const retiringPrincipal = draft.retiringPrincipal.trim();
  const name = draft.name.trim();
  return {
    granteePrincipal: draft.granteePrincipal.trim(),
    operations: draft.operations,
    ...(retiringPrincipal ? { retiringPrincipal } : {}),
    ...(name ? { name } : {}),
    ...(draft.constraintType === 'equals' ? { encryptionContextEquals: context } : {}),
    ...(draft.constraintType === 'subset' ? { encryptionContextSubset: context } : {}),
  };
}

function formatContext(context: Record<string, string>): string {
  return Object.entries(context)
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');
}

/** "Encryption context equals: team=a" and so on, or "-" without constraints. */
export function formatConstraints(grant: Grant): string {
  const parts: string[] = [];
  if (Object.keys(grant.encryptionContextEquals).length > 0) {
    parts.push(`Encryption context equals: ${formatContext(grant.encryptionContextEquals)}`);
  }
  if (Object.keys(grant.encryptionContextSubset).length > 0) {
    parts.push(`Encryption context subset: ${formatContext(grant.encryptionContextSubset)}`);
  }
  return parts.length > 0 ? parts.join('; ') : '-';
}
