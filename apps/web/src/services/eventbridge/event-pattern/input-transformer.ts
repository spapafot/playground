/** What a rule target receives once its input transformer has run, as the Sandbox shows it. */
export interface TransformerInput {
  event: Record<string, unknown>;
  /** Placeholder name to JSON path, such as "state" to "$.detail.state". */
  inputPaths: Record<string, string>;
  template: string;
  ruleName: string;
  ruleArn: string;
}

export type TransformerResult = { output: string } | { error: string };

const PLACEHOLDER = /<([A-Za-z0-9_.-]+)>/g;
const PATH_TOKEN = /^(?:\.([^.[\]]+)|\[(\d+)\]|\['([^']*)'\]|\["([^"]*)"\])/;
const ROOT = '$';

/** Reads a JSON path such as $.detail.items[0] or $['detail-type']; undefined when it misses. */
export function resolveJsonPath(document: unknown, path: string): unknown {
  if (!path.startsWith(ROOT)) return undefined;
  let rest = path.slice(ROOT.length);
  let current: unknown = document;
  while (rest.length > 0) {
    const match = PATH_TOKEN.exec(rest);
    if (!match || current === null || typeof current !== 'object') return undefined;
    const [token, dottedKey, index, singleQuotedKey, doubleQuotedKey] = match;
    const key = dottedKey ?? singleQuotedKey ?? doubleQuotedKey;
    if (index !== undefined) {
      if (!Array.isArray(current)) return undefined;
      current = current[Number(index)];
    } else if (key !== undefined && !Array.isArray(current)) {
      current = (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
    rest = rest.slice(token.length);
  }
  return current;
}

function reservedValues(input: TransformerInput): Map<string, unknown> {
  const envelope = Object.fromEntries(
    Object.entries(input.event).filter(([name]) => name !== 'detail'),
  );
  return new Map<string, unknown>([
    // EventBridge gives the event without its detail here, and the whole event as .json
    ['aws.events.event', envelope],
    ['aws.events.event.json', input.event],
    ['aws.events.rule-name', input.ruleName],
    ['aws.events.rule-arn', input.ruleArn],
    ['aws.events.event.ingestion-time', input.event.time ?? new Date().toISOString()],
  ]);
}

/** Text that sits inside a JSON string: quotes and backslashes are escaped. */
function escapeForString(text: string): string {
  return JSON.stringify(text).slice(1, -1);
}

function renderValue(value: unknown, isInsideString: boolean): string {
  if (!isInsideString) return value === undefined ? '""' : JSON.stringify(value);
  if (value === undefined) return '';
  return escapeForString(typeof value === 'string' ? value : JSON.stringify(value));
}

/** Whether each position of the template lies inside a JSON string. */
function stringPositions(template: string): boolean[] {
  const positions: boolean[] = [];
  let isInsideString = false;
  for (let index = 0; index < template.length; index += 1) {
    positions.push(isInsideString);
    const character = template[index];
    if (character === '\\' && isInsideString) {
      positions.push(isInsideString);
      index += 1;
    } else if (character === '"') {
      isInsideString = !isInsideString;
    }
  }
  return positions;
}

/**
 * Runs an input transformer the way the emulator does: a placeholder outside quotes takes the
 * value as JSON, inside quotes its text; a path that misses gives an empty value.
 */
export function applyInputTransformer(input: TransformerInput): TransformerResult {
  const reserved = reservedValues(input);
  const names = [...input.template.matchAll(PLACEHOLDER)].map(([, name]) => name ?? '');
  const unknownName = names.find((name) => !(name in input.inputPaths) && !reserved.has(name));
  if (unknownName !== undefined) {
    return { error: `The template uses <${unknownName}>, which is not an input path.` };
  }
  // EventBridge checks the template with each placeholder replaced by null
  try {
    JSON.parse(input.template.replace(PLACEHOLDER, 'null'));
  } catch {
    return {
      error:
        'The template must be JSON once each placeholder is replaced by null: an object, or text in quotes.',
    };
  }
  const isInsideString = stringPositions(input.template);
  const output = input.template.replace(PLACEHOLDER, (_match, name: string, offset: number) => {
    const path = input.inputPaths[name];
    const value = path === undefined ? reserved.get(name) : resolveJsonPath(input.event, path);
    return renderValue(value, isInsideString[offset] ?? false);
  });
  return { output };
}
