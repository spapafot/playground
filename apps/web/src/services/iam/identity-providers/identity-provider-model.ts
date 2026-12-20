export const MAX_SAML_NAME_LENGTH = 128;
export const MIN_METADATA_LENGTH = 1000;
export const MAX_URL_LENGTH = 255;
export const MAX_AUDIENCE_LENGTH = 255;
export const MAX_THUMBPRINTS = 5;
export const MAX_PRIVATE_KEYS = 2;
const HTTPS_PREFIX = 'https://';
const THUMBPRINT_PATTERN = /^[0-9a-fA-F]{40}$/;

export function validateSamlName(name: string): string | undefined {
  if (!name) return 'Enter a provider name.';
  if (name.length > MAX_SAML_NAME_LENGTH) {
    return `The name can have up to ${MAX_SAML_NAME_LENGTH} characters.`;
  }
  if (!/^[\w.-]+$/.test(name)) return "Use only alphanumeric characters and '._-'.";
  return undefined;
}

export function validateMetadataDocument(document: string | null): string | undefined {
  if (document === null) return 'Choose a metadata document.';
  if (document.length < MIN_METADATA_LENGTH) {
    return `The metadata document must hold at least ${MIN_METADATA_LENGTH} characters.`;
  }
  return undefined;
}

export function validateProviderUrl(url: string): string | undefined {
  if (!url) return 'Enter a provider URL.';
  if (!url.startsWith(HTTPS_PREFIX) || url.length === HTTPS_PREFIX.length) {
    return 'The URL must begin with https:// and name a host.';
  }
  if (url.length > MAX_URL_LENGTH) return `The URL can have up to ${MAX_URL_LENGTH} characters.`;
  if (/\s/.test(url)) return 'The URL cannot hold spaces.';
  return undefined;
}

export function validateAudience(
  audience: string,
  existing: readonly string[] = [],
): string | undefined {
  if (!audience.trim()) return 'Enter an audience.';
  if (audience.length > MAX_AUDIENCE_LENGTH) {
    return `The audience can have up to ${MAX_AUDIENCE_LENGTH} characters.`;
  }
  if (existing.includes(audience)) return 'This audience is already on the provider.';
  return undefined;
}

export function validateThumbprint(thumbprint: string): string | undefined {
  if (!THUMBPRINT_PATTERN.test(thumbprint)) return 'A thumbprint is 40 hexadecimal characters.';
  return undefined;
}

export const PROVIDER_TYPE_LABELS = { SAML: 'SAML', OIDC: 'OpenID Connect' } as const;
