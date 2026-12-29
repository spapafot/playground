export type TokenKind = 'key' | 'string' | 'literal' | 'comment' | 'tag' | 'plain';

export interface TemplateToken {
  kind: TokenKind;
  text: string;
}

const JSON_TOKENS =
  /"(?:[^"\\]|\\.)*"(?=\s*:)|"(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
const YAML_KEY =
  /^(\s*(?:- +)*)("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s#'"[\]{},!&*|>%@`-][^#]*?|-[^\s#][^#]*?)(:)(?=\s|$)/;
const YAML_COMMENT_START = /(?:^|\s)#/;
const YAML_LITERAL = /^(?:true|false|null|~|[-+]?\d+(?:\.\d+)?)$/;
const YAML_TAG = /^!\S*/;
const BLOCK_SCALAR = /^[|>][-+\d]*\s*$/;

function plain(text: string): TemplateToken[] {
  return text ? [{ kind: 'plain', text }] : [];
}

function highlightJsonLine(line: string): TemplateToken[] {
  const tokens: TemplateToken[] = [];
  let end = 0;
  for (const match of line.matchAll(JSON_TOKENS)) {
    const [text] = match;
    tokens.push(...plain(line.slice(end, match.index)));
    end = match.index + text.length;
    const isKey = text.startsWith('"') && /^\s*:/.test(line.slice(end));
    const kind = isKey ? 'key' : text.startsWith('"') ? 'string' : 'literal';
    tokens.push({ kind, text });
  }
  return [...tokens, ...plain(line.slice(end))];
}

/** Where a comment begins outside quotes, or the length of the text. */
function commentStart(text: string): number {
  let quote: string | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index] ?? '';
    if (quote) {
      if (character === '\\' && quote === '"') index += 1;
      else if (character === quote) quote = null;
    } else if (character === '#' && (index === 0 || /\s/.test(text[index - 1] ?? ''))) {
      return index;
    } else if (/["']/.test(character) && (index === 0 || /[\s,[{:(]/.test(text[index - 1] ?? ''))) {
      quote = character;
    }
  }
  return text.length;
}

function highlightYamlValue(text: string): TemplateToken[] {
  const commentIndex = YAML_COMMENT_START.test(text) ? commentStart(text) : text.length;
  const comment: TemplateToken[] =
    commentIndex < text.length ? [{ kind: 'comment', text: text.slice(commentIndex) }] : [];
  const value = text.slice(0, commentIndex);
  const leading = /^\s*/.exec(value)?.[0] ?? '';
  const trailing = value.trim() ? (/\s*$/.exec(value)?.[0] ?? '') : '';
  const core = value.slice(leading.length, value.length - trailing.length);
  const tag = YAML_TAG.exec(core)?.[0];
  if (tag) {
    return [
      ...plain(leading),
      { kind: 'tag', text: tag },
      ...highlightYamlValue(core.slice(tag.length)),
      ...plain(trailing),
      ...comment,
    ];
  }
  const kind = YAML_LITERAL.test(core) ? 'literal' : /^["']/.test(core) ? 'string' : 'plain';
  return [
    ...plain(leading),
    ...(core ? [{ kind, text: core } satisfies TemplateToken] : []),
    ...plain(trailing),
    ...comment,
  ];
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function highlightYaml(lines: readonly string[]): TemplateToken[][] {
  /** The indentation of the key whose block of text we are in. */
  let blockIndent: number | null = null;
  return lines.map((line) => {
    if (blockIndent !== null) {
      if (!line.trim() || indentOf(line) > blockIndent) return plain(line);
      blockIndent = null;
    }
    const key = YAML_KEY.exec(line);
    if (!key) {
      const dash = /^\s*(?:- +)+/.exec(line)?.[0] ?? '';
      const rest = line.slice(dash.length);
      if (BLOCK_SCALAR.test(rest)) blockIndent = indentOf(line);
      return [...plain(dash), ...highlightYamlValue(rest)];
    }
    const [whole, indent = '', name = '', colon = ''] = key;
    const value = line.slice(whole.length);
    if (BLOCK_SCALAR.test(value.trim().replace(YAML_TAG, '').trim())) blockIndent = indentOf(line);
    return [
      ...plain(indent),
      { kind: 'key', text: `${name}${colon}` } satisfies TemplateToken,
      ...highlightYamlValue(value),
    ];
  });
}

/**
 * Colours for a template, line by line. Only a help for reading: the tokens of a line always give
 * its exact text, also where the guess about a token is wrong.
 */
export function highlightTemplate(body: string): TemplateToken[][] {
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  return /^\s*[{[]/.test(body) ? lines.map(highlightJsonLine) : highlightYaml(lines);
}
