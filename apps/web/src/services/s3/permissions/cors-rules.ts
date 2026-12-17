import { getJsonErrorText } from '../../../utils/json';

interface ParsedCorsRules {
  rules: unknown[];
  errorText: string | null;
}

/** Reads the CORS editor. Blank text is an empty list, which removes the configuration. */
export function parseCorsRules(text: string): ParsedCorsRules {
  if (!text.trim()) return { rules: [], errorText: null };
  const syntaxError = getJsonErrorText(text);
  if (syntaxError) return { rules: [], errorText: syntaxError };
  const value: unknown = JSON.parse(text);
  return Array.isArray(value)
    ? { rules: value, errorText: null }
    : { rules: [], errorText: 'The CORS configuration must be a JSON array of rules.' };
}
