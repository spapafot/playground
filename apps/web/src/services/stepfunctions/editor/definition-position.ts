const TOKENS = /"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

function lineAt(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

interface OpenValue {
  /** The key or the index of the member that is read now. */
  segment: string;
  isArray: boolean;
}

/**
 * The line, from 1, of the member that a JSON pointer such as "/States/Pay/Next" names. A text
 * that holds only a part of the way gives the line of that part, and one that is no JSON none.
 */
export function lineOfPointer(text: string, pointer: string): number | null {
  const target = pointer
    .split('/')
    .slice(1)
    .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));
  const open: OpenValue[] = [];
  let matchedLength = 0;
  let line: number | null = target.length === 0 ? 1 : null;

  function visitMember(index: number): void {
    const isOnWay = open.every(({ segment }, depth) => segment === target[depth]);
    if (isOnWay && open.length > matchedLength) {
      matchedLength = open.length;
      line = lineAt(text, index);
    }
  }

  let lastString: { value: string; index: number } | null = null;
  for (const { 0: token, index } of text.matchAll(TOKENS)) {
    const current = open.at(-1);
    if (token === '{' || token === '[') {
      open.push({ segment: token === '[' ? '0' : '', isArray: token === '[' });
      if (token === '[') visitMember(index);
    } else if (token === '}' || token === ']') {
      open.pop();
    } else if (token === ',' && current?.isArray) {
      current.segment = String(Number(current.segment) + 1);
      visitMember(index);
    } else if (token === ':' && current && lastString) {
      current.segment = lastString.value;
      visitMember(lastString.index);
    } else if (token.startsWith('"')) {
      lastString = { value: readString(token), index };
    }
  }
  return line;
}

function readString(token: string): string {
  try {
    return JSON.parse(token) as string;
  } catch {
    return token.slice(1, -1);
  }
}
