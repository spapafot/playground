/** One key for the dynamic partitioning, made with a jq expression from each record. */
export interface PartitionKey {
  name: string;
  expression: string;
}

const KEY_PATTERN = /^\s*(?:"([\w-]+)"|(\w+))\s*:\s*(\S(?:[\s\S]*\S)?)\s*$/;
const OPENING = '([{';
const CLOSING = ')]}';

/** At the commas that are not inside brackets or a text. Null when they don't add up. */
function splitAtCommas(text: string): string[] | null {
  const parts = [''];
  let depth = 0;
  let isInText = false;
  let isEscaped = false;
  for (const character of text) {
    if (isInText) {
      if (character === '"' && !isEscaped) isInText = false;
      isEscaped = character === '\\' && !isEscaped;
    } else if (character === '"') isInText = true;
    else if (OPENING.includes(character)) depth += 1;
    else if (CLOSING.includes(character)) depth -= 1;
    if (depth < 0) return null;
    if (character === ',' && depth === 0 && !isInText) parts.push('');
    else parts[parts.length - 1] += character;
  }
  return depth === 0 && !isInText ? parts : null;
}

/** The keys of "{team:.team,day:.date[0:10]}". Null for a query that is no plain list of keys. */
export function parsePartitionQuery(query: string): PartitionKey[] | null {
  const text = query.trim();
  if (!text.startsWith('{') || !text.endsWith('}')) return null;
  const keys = splitAtCommas(text.slice(1, -1))?.map((part): PartitionKey | null => {
    const [, quotedName, name = quotedName, expression] = KEY_PATTERN.exec(part) ?? [];
    return name && expression ? { name, expression } : null;
  });
  return keys?.every((key) => key !== null) ? keys : null;
}

const QUERY_KEY_PATTERN = /!\{partitionKeyFromQuery:([^}]+)\}/g;
const FUNCTION_KEY_PATTERN = /!\{partitionKeyFromLambda:([^}]+)\}/g;

export function buildPartitionQuery(keys: readonly PartitionKey[]): string {
  // jq takes some names only in quotation marks: "day-of", "1st" and keywords such as "def". Without
  // them Firehose keeps the query, but every record fails
  const parts = keys.map(({ name, expression }) => `"${name.trim()}":${expression.trim()}`);
  return `{${parts.join(',')}}`;
}

/**
 * The names of the keys that a prefix takes from the query, not those of a Lambda function. Firehose
 * leaves out the spaces around them.
 */
export function queryKeysIn(prefix: string): string[] {
  return [...prefix.matchAll(QUERY_KEY_PATTERN)].map(([, name = '']) => name.trim());
}

/**
 * The names of the keys that a prefix takes from the Lambda function, with the spaces around them:
 * Firehose does not find such a key, whatever the function returns.
 */
export function functionKeysIn(prefix: string): string[] {
  return [...prefix.matchAll(FUNCTION_KEY_PATTERN)].map(([, name = '']) => name);
}

/** What "Apply dynamic partitioning keys" does: a folder for each key that has none yet. */
export function addPartitionFolders(prefix: string, keys: readonly PartitionKey[]): string {
  const present = queryKeysIn(prefix);
  const folders = keys
    .map(({ name }) => name.trim())
    .filter((name) => name && !present.includes(name))
    .map((name) => `!{partitionKeyFromQuery:${name}}/`)
    .join('');
  const separator = folders && prefix && !prefix.endsWith('/') ? '/' : '';
  return `${prefix}${separator}${folders}`;
}
