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
