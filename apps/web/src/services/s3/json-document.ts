import { getJsonErrorText } from '../../utils/json';

const JSON_INDENT_SPACES = 4;

/** Pretty-prints a JSON string as the console does; text that is not JSON is shown as is. */
export function formatJsonDocument(document: string | null): string {
  if (!document) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(document), null, JSON_INDENT_SPACES);
  } catch {
    return document;
  }
}

interface ParsedRules {
  rules: unknown[];
  errorText: string | null;
}

/** Reads an editor that holds a JSON array of rules. Blank text is an empty list. */
export function parseJsonRules(text: string, documentName: string): ParsedRules {
  if (!text.trim()) return { rules: [], errorText: null };
  const syntaxError = getJsonErrorText(text);
  if (syntaxError) return { rules: [], errorText: syntaxError };
  const value: unknown = JSON.parse(text);
  return Array.isArray(value)
    ? { rules: value, errorText: null }
    : { rules: [], errorText: `The ${documentName} must be a JSON array of rules.` };
}
