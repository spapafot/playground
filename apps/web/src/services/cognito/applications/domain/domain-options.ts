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
