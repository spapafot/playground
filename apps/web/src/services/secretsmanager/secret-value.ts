/** One row of the Key/value editor while it is being edited; keys may be empty or repeated. */
export interface KeyValueRow {
  key: string;
  value: string;
}

export type SecretValueTab = 'key-value' | 'plaintext';

/** What the Key/value and Plaintext editor holds: the active tab and both views' contents. */
export interface SecretValueDraft {
  tab: SecretValueTab;
  rows: KeyValueRow[];
  plaintext: string;
}

const JSON_INDENT = 2;

export function emptySecretValueDraft(): SecretValueDraft {
  return { tab: 'key-value', rows: [{ key: '', value: '' }], plaintext: '' };
}

/** The rows as a JSON object of strings, indented as the console's Plaintext tab shows them. */
export function rowsToPlaintext(rows: readonly KeyValueRow[]): string {
  return JSON.stringify(rowsToObject(rows), null, JSON_INDENT);
}

/** The rows as the compact JSON object that Secrets Manager stores. */
export function rowsToSecretString(rows: readonly KeyValueRow[]): string {
  return JSON.stringify(rowsToObject(rows));
}

function rowsToObject(rows: readonly KeyValueRow[]): Record<string, string> {
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

/**
 * The rows of a secret string that is a flat JSON object of strings; null for anything else
 * (plain text, arrays, nested objects, numbers), which only the Plaintext view can show.
 */
export function parseKeyValueRows(secretString: string): KeyValueRow[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(secretString);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const entries = Object.entries(parsed);
  if (!entries.every(([, value]) => typeof value === 'string')) return null;
  return entries.map(([key, value]) => ({ key, value: value as string }));
}

/** Indents valid JSON for display; anything else comes back as it is. */
export function formatJsonForDisplay(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, JSON_INDENT);
  } catch {
    return text;
  }
}

/** A draft that edits an existing value: Key/value when the value fits rows, else Plaintext. */
export function draftFromSecretString(secretString: string): SecretValueDraft {
  const rows = parseKeyValueRows(secretString);
  return rows && rows.length > 0
    ? { tab: 'key-value', rows, plaintext: rowsToPlaintext(rows) }
    : { tab: 'plaintext', rows: [], plaintext: secretString };
}

/** True when the Plaintext text can be shown as rows: empty, or a flat JSON object of strings. */
export function plaintextFitsRows(plaintext: string): boolean {
  return plaintext.trim() === '' || parseKeyValueRows(plaintext) !== null;
}

function hasRepeatedKeys(rows: readonly KeyValueRow[]): boolean {
  return new Set(rows.map((row) => row.key)).size < rows.length;
}

/**
 * Switches the editor's tab, converting as the console does: rows become JSON text, and JSON
 * text that fits rows becomes rows. A switch that would lose data is refused (null): text that
 * does not fit rows stays on Plaintext, and rows with a repeated key stay on Key/value, because a
 * JSON object keeps only one value per key.
 */
export function switchSecretValueTab(
  draft: SecretValueDraft,
  tab: SecretValueTab,
): SecretValueDraft | null {
  if (tab === draft.tab) return draft;
  if (tab === 'plaintext') {
    if (hasRepeatedKeys(draft.rows)) return null;
    return { ...draft, tab, plaintext: rowsToPlaintext(draft.rows) };
  }
  if (!plaintextFitsRows(draft.plaintext)) return null;
  const rows = parseKeyValueRows(draft.plaintext) ?? [];
  return { ...draft, tab, rows: rows.length > 0 ? rows : [{ key: '', value: '' }] };
}

/** The string to store for a draft: compact JSON from rows, or the text as typed. */
export function secretStringFromDraft(draft: SecretValueDraft): string {
  return draft.tab === 'key-value' ? rowsToSecretString(draft.rows) : draft.plaintext;
}

/** One entry per row: the error under its key, or null. */
export function validateKeyValueRows(rows: readonly KeyValueRow[]): Array<string | null> {
  return rows.map((row, index) => {
    if (row.key.trim() === '') return 'Enter a secret key.';
    const repeated = rows.some((other, otherIndex) => otherIndex < index && other.key === row.key);
    return repeated ? 'Secret keys must be unique.' : null;
  });
}

/** The draft's error that is not tied to one row, or null when it can be stored. */
export function validateSecretValueDraft(draft: SecretValueDraft): string | null {
  if (draft.tab === 'plaintext') {
    return draft.plaintext.trim() === '' ? 'Enter a secret value.' : null;
  }
  if (draft.rows.length === 0) return 'Add at least one key/value pair.';
  return validateKeyValueRows(draft.rows).some(Boolean) ? 'Fix the secret keys.' : null;
}
