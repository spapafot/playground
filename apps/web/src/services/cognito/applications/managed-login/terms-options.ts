import type { TermsName } from '../applications-types';

export const TERMS_NAME_OPTIONS: readonly { value: TermsName; label: string }[] = [
  { value: 'terms-of-use', label: 'Terms of use' },
  { value: 'privacy-policy', label: 'Privacy policy' },
];

export function termsTitle(termsName: string): string {
  return TERMS_NAME_OPTIONS.find((option) => option.value === termsName)?.label ?? termsName;
}

const MAX_LINK_LENGTH = 1024;

export function validateTermsLink(link: string): string | undefined {
  const trimmed = link.trim();
  if (!trimmed) return 'Enter the URL of the document.';
  if (trimmed.length > MAX_LINK_LENGTH) return `URLs can have up to ${MAX_LINK_LENGTH} characters.`;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return 'Enter an HTTP or HTTPS URL.';
    }
  } catch {
    return 'Enter a valid URL, for example https://example.com/terms.';
  }
  return undefined;
}
