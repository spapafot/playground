import { isObject, type JsonObject } from '../json-values';

/**
 * Get documentation fills in the widget's parameters from the first ```yaml block of the
 * function's Markdown, as the console does. Playground has no YAML library, so this reads the
 * YAML the samples use: nested mappings and lists by indentation, plain and quoted scalars,
 * `|` and `>` blocks, JSON-style flow values and comments. Anything else fills in nothing.
 */

const YAML_BLOCK_PATTERN = /```[ \t]*ya?ml[ \t]*\r?\n([\s\S]*?)```/i;
const KEY_PATTERN = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#'"][^:#]*?)\s*:(?:\s+(.*))?$/;
const NUMBER_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const COMMENT_PATTERN = /\s+#.*$/;
const SEQUENCE_ITEM_PATTERN = /^-(?:\s+|$)/;

interface Line {
  indent: number;
  text: string;
}

class YamlSubsetError extends Error {}

function toLines(source: string): Line[] {
  const lines: Line[] = [];
  for (const raw of source.split(/\r?\n/)) {
    if (raw.trim() === '' || raw.trim().startsWith('#')) continue;
    if (/^\s*\t/.test(raw)) throw new YamlSubsetError('Tabs');
    const text = raw.trimStart();
    lines.push({ indent: raw.length - text.length, text: text.trimEnd() });
  }
  return lines;
}

function parseScalar(raw: string): unknown {
  const text = raw.startsWith('"') || raw.startsWith("'") ? raw : raw.replace(COMMENT_PATTERN, '');
  if (text.startsWith('"')) return JSON.parse(text) as unknown;
  if (text.startsWith("'")) {
    if (!text.endsWith("'") || text.length < 2) throw new YamlSubsetError('Quote');
    return text.slice(1, -1).replaceAll("''", "'");
  }
  if (text.startsWith('[') || text.startsWith('{')) return JSON.parse(text) as unknown;
  if (text === 'true' || text === 'false') return text === 'true';
  if (text === 'null' || text === '~' || text === '') return null;
  if (NUMBER_PATTERN.test(text)) return Number(text);
  return text;
}

function parseKey(raw: string): string {
  if (raw.startsWith('"')) return JSON.parse(raw) as string;
  if (raw.startsWith("'")) return raw.slice(1, -1).replaceAll("''", "'");
  return raw.trim();
}

class Parser {
  private position = 0;

  constructor(private readonly lines: Line[]) {}

  parseDocument(): unknown {
    const first = this.lines[0];
    if (first === undefined) return null;
    const value = this.parseBlock(first.indent);
    if (this.position < this.lines.length) throw new YamlSubsetError('Indentation');
    return value;
  }

  private parseBlock(indent: number): unknown {
    const line = this.lines[this.position];
    if (line === undefined) return null;
    return SEQUENCE_ITEM_PATTERN.test(line.text)
      ? this.parseSequence(indent)
      : this.parseMapping(indent);
  }

  private parseSequence(indent: number): unknown[] {
    const items: unknown[] = [];
    for (let line = this.lines[this.position]; line?.indent === indent;) {
      if (!SEQUENCE_ITEM_PATTERN.test(line.text)) break;
      const rest = line.text.slice(1).trimStart();
      if (rest === '') {
        this.position += 1;
        items.push(this.parseNested(indent));
      } else if (KEY_PATTERN.test(rest) && !/^["'[{]/.test(rest)) {
        // "- key: value" starts a mapping whose keys line up after the dash
        const itemIndent = indent + line.text.length - rest.length;
        this.lines[this.position] = { indent: itemIndent, text: rest };
        items.push(this.parseMapping(itemIndent));
      } else {
        this.position += 1;
        items.push(parseScalar(rest));
      }
      line = this.lines[this.position];
    }
    return items;
  }

  private parseMapping(indent: number): JsonObject {
    const mapping: JsonObject = {};
    for (let line = this.lines[this.position]; line?.indent === indent;) {
      const match = KEY_PATTERN.exec(line.text);
      if (match === null) throw new YamlSubsetError(`Not a key: ${line.text}`);
      const key = parseKey(match[1] ?? '');
      const rest = match[2]?.trim() ?? '';
      this.position += 1;
      if (rest === '|' || rest === '>') {
        mapping[key] = this.parseTextBlock(indent, rest);
      } else if (rest === '' || rest.startsWith('#')) {
        mapping[key] = this.parseValueBelow(indent);
      } else {
        mapping[key] = parseScalar(rest);
      }
      line = this.lines[this.position];
    }
    return mapping;
  }

  /** A key's value on the next lines: deeper, or a list at the key's own indentation. */
  private parseValueBelow(indent: number): unknown {
    const next = this.lines[this.position];
    if (next === undefined) return null;
    if (next.indent === indent && SEQUENCE_ITEM_PATTERN.test(next.text)) {
      return this.parseSequence(indent);
    }
    return this.parseNested(indent);
  }

  private parseNested(parentIndent: number): unknown {
    const next = this.lines[this.position];
    if (next === undefined || next.indent <= parentIndent) return null;
    return this.parseBlock(next.indent);
  }

  private parseTextBlock(parentIndent: number, style: '|' | '>'): string {
    const parts: string[] = [];
    for (let line = this.lines[this.position]; line !== undefined;) {
      if (line.indent <= parentIndent) break;
      parts.push(line.text);
      this.position += 1;
      line = this.lines[this.position];
    }
    return parts.join(style === '|' ? '\n' : ' ') + '\n';
  }
}

/** Parses the YAML subset described above; undefined when the text is outside it. */
export function parseSimpleYaml(source: string): unknown {
  try {
    return new Parser(toLines(source)).parseDocument();
  } catch {
    return undefined;
  }
}

/** The parameters the documentation's first ```yaml block gives, or null when it gives none. */
export function paramsFromDocumentation(markdown: string): JsonObject | null {
  const block = YAML_BLOCK_PATTERN.exec(markdown)?.[1];
  if (block === undefined) return null;
  const parsed = parseSimpleYaml(block);
  return isObject(parsed) ? parsed : null;
}
