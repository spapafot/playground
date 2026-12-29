/**
 * Reads a template only as far as Playground has to, without a YAML parser: JSON, and YAML in
 * block style. Anything else is answered as unreadable, and the caller takes the safe side.
 */

// The key of a line of YAML in block style: plain, or in one of the two quotes
const YAML_KEY_PATTERN = /^ *(?:"([^"]+)" *|'([^']+)' *|([^\s#"'{[&*!|>%@`-][^#]*?)):(?=\s|$)(.*)$/;
const YAML_LIST_ITEM_PATTERN = /^ *-(?:\s|$)/;
const YAML_SKIPPED_LINE = /^\s*(#.*)?$|^---|^%/;
// "AWS::Serverless-2016-10-31", or a macro of another account such as "123456789012::Name"
const TRANSFORM_NAME_PATTERN = /\w[\w-]*::[\w:-]+/g;

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The entries of a JSON object with their values as text. */
function jsonEntries(text: string): Map<string, string> | null {
  const value = parseJson(text);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return new Map(Object.entries(value).map(([key, entry]) => [key, JSON.stringify(entry)]));
}

/** The entries of a YAML mapping in block style with their texts, or null for anything else. */
function yamlEntries(text: string): Map<string, string> | null {
  const entries = new Map<string, string[]>();
  let indentation: number | null = null;
  let current: string[] | null = null;
  for (const line of text.split(/\r?\n/)) {
    const lineIndentation = line.search(/\S/);
    // The items of a list may stand right below their key, without an indentation of their own
    const isNested =
      indentation !== null &&
      (lineIndentation > indentation ||
        (lineIndentation === indentation && YAML_LIST_ITEM_PATTERN.test(line)));
    if (current && (isNested || lineIndentation < 0)) {
      current.push(line);
      continue;
    }
    if (YAML_SKIPPED_LINE.test(line)) continue;
    const match = YAML_KEY_PATTERN.exec(line);
    if (!match) return null;
    indentation ??= lineIndentation;
    if (lineIndentation !== indentation) return null;
    current = [match[4] ?? ''];
    entries.set(match[1] ?? match[2] ?? match[3]?.trimEnd() ?? '', current);
  }
  return new Map([...entries].map(([key, lines]) => [key, lines.join('\n')]));
}

/** The entries of a mapping with their values as text, or null when the text cannot be read. */
export function entriesOf(text: string): Map<string, string> | null {
  return jsonEntries(text) ?? yamlEntries(text);
}

/** The transforms that a template names at its top, as far as they can be read. */
export function readTransforms(template: string): string[] {
  const declaration = entriesOf(template)?.get('Transform')?.replace(/#.*$/gm, '') ?? '';
  return [...new Set(declaration.match(TRANSFORM_NAME_PATTERN))];
}
