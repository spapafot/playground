import { isS3Uri } from '../../../components/s3-location';
import type { GranteeType, GrantPermission } from './access-grants-types';

/** The location that covers every bucket of the account in the Region. */
export const DEFAULT_SCOPE = 's3://';
/** Room for a bucket and a short prefix on one line in the grants and locations tables. */
export const SCOPE_MIN_WIDTH = 170;
const IAM_PRINCIPAL_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:(user|role)\/\S+$/;
const ATTRIBUTE_PREFIX = 'aws:TransactionContext/IdentityProvider/';
const ATTRIBUTE_TEXT_PATTERN = /^[\w.:/+@-]{1,128}$/;
const ATTRIBUTE_VALUE_PATTERN = /^[\w.:/+@=\s-]{1,128}$/;
const MAX_NAME_LENGTH = 128;

export const GRANTEE_TYPE_LABELS: Record<GranteeType, string> = {
  DIRECTORY_USER: 'Directory user',
  DIRECTORY_GROUP: 'Directory group',
  ATTRIBUTE: 'Attribute',
  IAM: 'IAM principal',
};

const PERMISSION_LABELS: Record<GrantPermission, string> = {
  READ: 'Read',
  WRITE: 'Write',
  READWRITE: 'Read, Write',
};

export function formatPermission(permission: GrantPermission): string {
  return PERMISSION_LABELS[permission];
}

/** "department=Finance" instead of the full claim name. Other grantees are shown as stored. */
export function formatGrantee(granteeId: string): string {
  return granteeId.startsWith(ATTRIBUTE_PREFIX)
    ? granteeId.slice(ATTRIBUTE_PREFIX.length)
    : granteeId;
}

export function locationScopeError(scope: string): string | undefined {
  return scope === DEFAULT_SCOPE || isS3Uri(scope)
    ? undefined
    : 'Enter s3://, or an S3 URI such as s3://bucket/prefix.';
}

/** The form "Create grant", with the grantee's fields as typed. */
export interface GrantFormValues {
  /** The ID and the scope of the chosen location, or null. */
  location: { id: string; scope: string } | null;
  subprefix: string;
  isObject: boolean;
  canRead: boolean;
  canWrite: boolean;
  granteeType: GranteeType;
  /** The subject, the group name or the ARN. */
  granteeId: string;
  claimKey: string;
  claimValue: string;
}

export const EMPTY_GRANT_FORM: GrantFormValues = {
  location: null,
  subprefix: '',
  isObject: false,
  canRead: true,
  canWrite: false,
  granteeType: 'DIRECTORY_USER',
  granteeId: '',
  claimKey: '',
  claimValue: '',
};

export type GrantFormErrors = Partial<
  Record<'location' | 'subprefix' | 'permission' | 'granteeId' | 'claimKey' | 'claimValue', string>
>;

function granteeIdError({ granteeType, granteeId }: GrantFormValues): string | undefined {
  if (granteeType === 'IAM') {
    return IAM_PRINCIPAL_PATTERN.test(granteeId)
      ? undefined
      : 'Enter the ARN of an IAM user or role.';
  }
  return granteeId.trim() && granteeId.length <= MAX_NAME_LENGTH
    ? undefined
    : `Enter 1 to ${MAX_NAME_LENGTH} characters.`;
}

function subprefixError({ location, subprefix, isObject }: GrantFormValues): string | undefined {
  if (subprefix) return undefined;
  if (isObject) return 'Enter the key of the object.';
  return location?.scope === DEFAULT_SCOPE
    ? 'Enter a bucket, or a bucket and prefix. A grant on s3:// must narrow the scope.'
    : undefined;
}

export function validateGrantForm(form: GrantFormValues): GrantFormErrors {
  return {
    location: form.location ? undefined : 'Choose a location.',
    subprefix: subprefixError(form),
    permission: form.canRead || form.canWrite ? undefined : 'Choose at least one permission.',
    ...(form.granteeType === 'ATTRIBUTE'
      ? {
          claimKey: ATTRIBUTE_TEXT_PATTERN.test(form.claimKey) ? undefined : 'Enter a key.',
          claimValue: ATTRIBUTE_VALUE_PATTERN.test(form.claimValue) ? undefined : 'Enter a value.',
        }
      : { granteeId: granteeIdError(form) }),
  };
}

export function toPermission({
  canRead,
  canWrite,
}: Pick<GrantFormValues, 'canRead' | 'canWrite'>): GrantPermission {
  if (canRead && canWrite) return 'READWRITE';
  return canWrite ? 'WRITE' : 'READ';
}

export function toGranteeId({
  granteeType,
  granteeId,
  claimKey,
  claimValue,
}: GrantFormValues): string {
  return granteeType === 'ATTRIBUTE' ? `${ATTRIBUTE_PREFIX}${claimKey}=${claimValue}` : granteeId;
}

/** The scope S3 stores for the grant, shown while the form is filled in. */
export function previewScope({ location, subprefix }: GrantFormValues): string | null {
  if (!location) return null;
  if (!subprefix) return location.scope;
  return location.scope.endsWith('/')
    ? `${location.scope}${subprefix}`
    : `${location.scope}/${subprefix}`;
}
