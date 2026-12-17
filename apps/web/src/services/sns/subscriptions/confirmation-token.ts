const TOKEN_PARAMETER = 'Token';

/**
 * Reads the token from what the user pasted: the confirmation URL of the message, or the token on
 * its own. Returns null for empty text and for a URL without a token.
 */
export function readConfirmationToken(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!URL.canParse(trimmed)) return trimmed;
  return new URL(trimmed).searchParams.get(TOKEN_PARAMETER);
}
