import { parseLines } from '../identity-memory/identity-memory-format';

// The emulator's rules (docs/screens/agentcore-identity-memory.md "Emulator behaviour")
const API_KEY_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const IDENTITY_NAME_PATTERN = /^[A-Za-z0-9_.-]{3,255}$/;
const RETURN_URL_PATTERN = /^\w+:\/?\/?\S+$/;
const MAX_API_KEY_LENGTH = 65_536;
const MAX_URL_LENGTH = 2048;

export const API_KEY_NAME_CONSTRAINT =
  'Up to 128 characters: letters, numbers, hyphens (-) and underscores (_).';
export const IDENTITY_NAME_CONSTRAINT =
  '3 to 255 characters: letters, numbers, periods (.), hyphens (-) and underscores (_).';

export function apiKeyNameError(name: string): string | undefined {
  if (!name) return 'Enter a name.';
  return API_KEY_NAME_PATTERN.test(name) ? undefined : API_KEY_NAME_CONSTRAINT;
}

export function apiKeyError(apiKey: string): string | undefined {
  if (!apiKey) return 'Enter the API key.';
  return apiKey.length > MAX_API_KEY_LENGTH ? 'Use up to 65,536 characters.' : undefined;
}

export function identityNameError(name: string): string | undefined {
  if (!name) return 'Enter a name.';
  return IDENTITY_NAME_PATTERN.test(name) ? undefined : IDENTITY_NAME_CONSTRAINT;
}

/** The URLs of a text with one per line, each of them once. */
export function parseReturnUrls(text: string): string[] {
  return [...new Set(parseLines(text))];
}

export function returnUrlsError(text: string): string | undefined {
  const urls = parseReturnUrls(text);
  if (urls.some((url) => !RETURN_URL_PATTERN.test(url))) {
    return 'Enter a full URL on each line, for example https://example.com/callback.';
  }
  return urls.some((url) => url.length > MAX_URL_LENGTH)
    ? 'Use up to 2,048 characters for each URL.'
    : undefined;
}
