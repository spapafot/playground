import type { Parameter } from '@aws-sdk/client-cloudformation';

/** What CloudFormation shows instead of the value of a parameter with NoEcho. */
export const MASKED_VALUE = '****';

const PROPERTIES = 'Properties';
// The key of a line of YAML in block style: plain, or in one of the two quotes
const YAML_KEY_PATTERN = /^ *(?:"([^"]+)" *|'([^']+)' *|([^\s#"'{[&*!|>%@`-][^#]*?)):(?=\s|$)(.*)$/;
const YAML_LIST_ITEM_PATTERN = /^ *-(?:\s|$)/;
const YAML_SKIPPED_LINE = /^\s*(#.*)?$|^---|^%/;

/**
 * The attributes of a resource whose values come from a NoEcho parameter, as paths such as
 * "/Properties/Password" or "/Properties". "all" when the template cannot be read well enough.
 */
export type SecretAttributes = ReadonlySet<string> | 'all';

const NONE: SecretAttributes = new Set<string>();

/** The parameters whose values CloudFormation hides. */
export function maskedParameterKeys(parameters: readonly Parameter[] | undefined): string[] {
  return (parameters ?? [])
    .filter(({ ParameterValue }) => ParameterValue === MASKED_VALUE)
    .map(({ ParameterKey = '' }) => ParameterKey);
}

function escapeForPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Finds !Ref Name, Ref: Name, "Ref": "Name" and ${Name}. */
function referencePattern(parameterKeys: readonly string[]): RegExp {
  const names = parameterKeys.map(escapeForPattern).join('|');
  return new RegExp(
    `(?:\\bRef["']?\\s*:|!Ref)\\s*["']?(?:${names})(?!\\w)|\\$\\{\\s*(?:${names})\\s*\\}`,
  );
}

function parseJson(text: string): unknown {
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

function entriesOf(text: string): Map<string, string> | null {
  return jsonEntries(text) ?? yamlEntries(text);
}

/**
 * Finds what a NoEcho parameter feeds in one resource. CloudFormation answers the property values
 * of change sets and drift results in clear text, so Playground masks them itself. It reads the
 * template only as far as it has to: without a YAML parser, a resource that is not in block style
 * counts as secret as a whole.
 */
export function findSecretAttributes(
  template: string,
  logicalId: string,
  parameterKeys: readonly string[],
): SecretAttributes {
  if (parameterKeys.length === 0) return NONE;
  const reference = referencePattern(parameterKeys);
  if (!reference.test(template)) return NONE;
  const resources = entriesOf(entriesOf(template)?.get('Resources') ?? '');
  if (!resources || resources.size === 0) return 'all';
  const resource = resources.get(logicalId);
  if (resource === undefined || !reference.test(resource)) return NONE;
  const attributes = entriesOf(resource);
  if (!attributes) return 'all';

  const paths = new Set<string>();
  for (const [attribute, text] of attributes) {
    if (!reference.test(text)) continue;
    const properties = attribute === PROPERTIES ? entriesOf(text) : null;
    if (!properties) {
      paths.add(`/${attribute}`);
      continue;
    }
    for (const [property, propertyText] of properties) {
      if (reference.test(propertyText)) paths.add(`/${PROPERTIES}/${property}`);
    }
  }
  return paths;
}

export function joinSecretAttributes(...parts: SecretAttributes[]): SecretAttributes {
  if (parts.includes('all')) return 'all';
  return new Set(parts.flatMap((part) => [...part]));
}

/** `path` can go deeper than the attribute, for example "/Properties/Environment/Variables/KEY". */
export function isSecretPath(path: string, secrets: SecretAttributes): boolean {
  if (secrets === 'all') return true;
  return [...secrets].some((secret) => path === secret || path.startsWith(`${secret}/`));
}

function maskEntries(entries: unknown, isMasked: (key: string) => boolean): unknown {
  if (typeof entries !== 'object' || entries === null) return MASKED_VALUE;
  return Object.fromEntries(
    Object.entries(entries).map(([key, value]) => [key, isMasked(key) ? MASKED_VALUE : value]),
  );
}

/** Masks the JSON text of a resource, such as {"Properties":{"Password":"..."}}. */
export function maskResource(
  resource: string | undefined,
  secrets: SecretAttributes,
): string | undefined {
  if (resource === undefined || (secrets !== 'all' && secrets.size === 0)) return resource;
  const attributes = parseJson(resource);
  if (typeof attributes !== 'object' || attributes === null) return MASKED_VALUE;
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(attributes).map(([attribute, value]) => {
        if (attribute === PROPERTIES) {
          return [
            attribute,
            maskEntries(value, (key) => isSecretPath(`/${PROPERTIES}/${key}`, secrets)),
          ];
        }
        return [attribute, isSecretPath(`/${attribute}`, secrets) ? MASKED_VALUE : value];
      }),
    ),
  );
}
