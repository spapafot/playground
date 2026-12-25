interface HeaderEntry {
  key: string;
  value: string;
}

interface HeaderRule {
  pattern: string;
  headers: HeaderEntry[];
}

// Control characters cannot sit in a single-quoted YAML scalar
const LAST_CONTROL_CODE = 0x1f;
const DELETE_CODE = 0x7f;

function hasControlCharacter(text: string): boolean {
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= LAST_CONTROL_CODE || code === DELETE_CODE) return true;
  }
  return false;
}

function isHeaderEntry(value: unknown): value is HeaderEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.key === 'string' && typeof entry.value === 'string';
}

function isHeaderRule(value: unknown): value is HeaderRule {
  if (typeof value !== 'object' || value === null) return false;
  const rule = value as Record<string, unknown>;
  return (
    typeof rule.pattern === 'string' &&
    Array.isArray(rule.headers) &&
    rule.headers.every(isHeaderEntry)
  );
}

/** The emulator's stored form: the rules as a JSON array (or wrapped as in customHttp.yml). */
function parseStoredRules(stored: string): HeaderRule[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return null;
  }
  const rules =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).customHeaders
      : parsed;
  return Array.isArray(rules) && rules.every(isHeaderRule) ? rules : null;
}

/** Single quotes as in the AWS examples; JSON's double-quoted form is valid YAML otherwise. */
function yamlScalar(text: string): string {
  if (hasControlCharacter(text)) return JSON.stringify(text);
  return `'${text.replaceAll("'", "''")}'`;
}

function renderRule(rule: HeaderRule): string[] {
  const lines = [`  - pattern: ${yamlScalar(rule.pattern)}`];
  if (rule.headers.length === 0) return [...lines, '    headers: []'];
  lines.push('    headers:');
  for (const header of rule.headers) {
    lines.push(
      `      - key: ${yamlScalar(header.key)}`,
      `        value: ${yamlScalar(header.value)}`,
    );
  }
  return lines;
}

/** Whether the site can use the stored headers: the emulator ignores text that it cannot read. */
export function areHeadersReadable(stored: string | undefined): boolean {
  return !stored || parseStoredRules(stored) !== null;
}

/**
 * The app's custom headers as customHttp.yml. The emulator parses the YAML it is given and
 * stores the rules as JSON, so they are rendered back; text it could not parse is stored (and
 * returned) as given.
 */
export function renderCustomHeadersYaml(stored: string | undefined): string {
  if (!stored) return '';
  const rules = parseStoredRules(stored);
  if (!rules) return stored;
  if (rules.length === 0) return 'customHeaders: []\n';
  return ['customHeaders:', ...rules.flatMap(renderRule)].join('\n') + '\n';
}
