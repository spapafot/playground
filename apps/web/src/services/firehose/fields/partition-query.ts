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

export function buildPartitionQuery(keys: readonly PartitionKey[]): string {
  return `{${keys.map(({ name, expression }) => `${name.trim()}:${expression.trim()}`).join(',')}}`;
}

/** What "Apply dynamic partitioning keys" writes: one folder for each key. */
export function buildPartitionPrefix(keys: readonly PartitionKey[]): string {
  return keys
    .filter(({ name }) => name.trim())
    .map(({ name }) => `!{partitionKeyFromQuery:${name.trim()}}/`)
    .join('');
}
