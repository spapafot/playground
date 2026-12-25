import type { UserPoolTier } from '../../cognito-types';
import type { IssuerType, ManagedLoginVersion } from '../applications-types';

export const MANAGED_LOGIN_VERSION: ManagedLoginVersion = 2;
export const HOSTED_UI_VERSION: ManagedLoginVersion = 1;

interface VersionOption {
  value: ManagedLoginVersion;
  label: string;
  description: string;
}

export const BRANDING_VERSION_OPTIONS: readonly VersionOption[] = [
  {
    value: MANAGED_LOGIN_VERSION,
    label: 'Managed login',
    description:
      'The updated sign-up and sign-in pages, styled with the managed login branding editor.',
  },
  {
    value: HOSTED_UI_VERSION,
    label: 'Hosted UI (classic)',
    description: 'The classic sign-up and sign-in pages, styled with CSS.',
  },
];

/** Cognito refuses managed login on the Lite plan. */
export function isVersionAvailable(
  version: ManagedLoginVersion,
  tier: UserPoolTier | undefined,
): boolean {
  return version !== MANAGED_LOGIN_VERSION || tier !== 'LITE';
}

/** What a new domain serves unless the user chooses. */
export function defaultVersion(tier: UserPoolTier | undefined): ManagedLoginVersion {
  return isVersionAvailable(MANAGED_LOGIN_VERSION, tier)
    ? MANAGED_LOGIN_VERSION
    : HOSTED_UI_VERSION;
}

export function brandingVersionLabel(version: ManagedLoginVersion): string {
  return BRANDING_VERSION_OPTIONS.find((option) => option.value === version)?.label ?? '-';
}

export const ISSUER_TYPE_OPTIONS: readonly {
  value: IssuerType;
  label: string;
  description: string;
}[] = [
  {
    value: 'ORIGINAL',
    label: 'Original',
    description: 'Tokens and the OIDC well-known endpoints use the original issuer URL.',
  },
  {
    value: 'UPDATED',
    label: 'Updated',
    description: 'Tokens and the OIDC well-known endpoints use the updated issuer URL.',
  },
];

export function issuerTypeLabel(issuerType: IssuerType): string {
  return ISSUER_TYPE_OPTIONS.find((option) => option.value === issuerType)?.label ?? issuerType;
}

/** The emulator's (and Cognito's) rule for a prefix domain. */
const DOMAIN_PREFIX_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** Cognito's rule for the length of a custom domain. */
const MAX_DOMAIN_NAME_LENGTH = 63;
/** At least two labels of letters, numbers and hyphens. */
const DOMAIN_NAME_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const RESERVED_WORDS: readonly string[] = ['aws', 'amazon', 'cognito'];

export const DOMAIN_PREFIX_CONSTRAINT =
  'Up to 63 lowercase letters, numbers and hyphens. The prefix cannot start or end with a ' +
  'hyphen, or contain the reserved words aws, amazon or cognito.';

export function validateDomainPrefix(prefix: string): string | undefined {
  const trimmed = prefix.trim();
  if (!trimmed) return 'Enter a domain prefix.';
  if (!DOMAIN_PREFIX_PATTERN.test(trimmed)) {
    return 'Use lowercase letters, numbers and hyphens, without a hyphen at the start or end.';
  }
  const reserved = RESERVED_WORDS.find((word) => trimmed.includes(word));
  if (reserved) return `The prefix cannot contain the reserved word ${reserved}.`;
  return undefined;
}

export const DOMAIN_NAME_CONSTRAINT =
  'A domain name of up to 63 lowercase letters, numbers, hyphens and dots, such as auth.example.com.';

export function validateDomainName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a domain name.';
  if (trimmed.length > MAX_DOMAIN_NAME_LENGTH) {
    return `Up to ${MAX_DOMAIN_NAME_LENGTH} characters.`;
  }
  if (!DOMAIN_NAME_PATTERN.test(trimmed)) {
    return 'Enter a lowercase domain name with at least one dot, such as auth.example.com.';
  }
  return undefined;
}

const DOMAIN_STATUS_LABELS: Readonly<Record<string, string>> = {
  ACTIVE: 'Active',
  CREATING: 'Creating',
  UPDATING: 'Updating',
  DELETING: 'Deleting',
  FAILED: 'Failed',
};

export function domainStatusLabel(status: string): string {
  return DOMAIN_STATUS_LABELS[status] ?? status;
}
