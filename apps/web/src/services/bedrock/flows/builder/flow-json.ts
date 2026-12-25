import type { FlowDefinition } from '../flow-types';

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasTexts(value: unknown, members: readonly string[]): boolean {
  return isObject(value) && members.every((member) => typeof value[member] === 'string');
}

/** Whether a member is left out, or a list of objects that have the given text members. */
function isListOf(value: unknown, members: readonly string[]): boolean {
  return (
    value === undefined || (Array.isArray(value) && value.every((item) => hasTexts(item, members)))
  );
}

function hasConditionList(node: JsonObject): boolean {
  if (node.configuration === undefined) return true;
  if (!isObject(node.configuration)) return false;
  const { condition } = node.configuration;
  return (
    condition === undefined || (isObject(condition) && isListOf(condition.conditions, ['name']))
  );
}

function hasPorts(connection: JsonObject): boolean {
  const { configuration } = connection;
  if (configuration === undefined) return true;
  if (!isObject(configuration)) return false;
  const { data, conditional } = configuration;
  return (
    (data === undefined || hasTexts(data, ['sourceOutput', 'targetInput'])) &&
    (conditional === undefined || hasTexts(conditional, ['condition']))
  );
}

function isNodeList(nodes: unknown): boolean {
  if (!isListOf(nodes, ['name', 'type'])) return false;
  return ((nodes ?? []) as JsonObject[]).every(
    (node) =>
      isListOf(node.inputs, ['name', 'type', 'expression']) &&
      isListOf(node.outputs, ['name', 'type']) &&
      hasConditionList(node),
  );
}

function isConnectionList(connections: unknown): boolean {
  if (!isListOf(connections, ['name', 'type', 'source', 'target'])) return false;
  return ((connections ?? []) as JsonObject[]).every(hasPorts);
}

export type ParsedDefinition =
  { definition: FlowDefinition; error?: undefined } | { definition?: undefined; error: string };

/**
 * Checks only what the form needs to show the definition. Members that Bedrock does not know stay
 * in, so that the API can name them.
 */
export function parseFlowDefinition(text: string): ParsedDefinition {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { error: `Invalid JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (!isObject(value)) return { error: 'Enter a JSON object with nodes and connections.' };
  if (!isNodeList(value.nodes)) {
    return {
      error:
        'Each node needs a name and a type, each input a name, a type and an expression, and each output a name and a type.',
    };
  }
  if (!isConnectionList(value.connections)) {
    return {
      error:
        'Each connection needs a name, a type, a source and a target, and its configuration the output and input, or the condition, that it connects.',
    };
  }
  return { definition: value as FlowDefinition };
}
