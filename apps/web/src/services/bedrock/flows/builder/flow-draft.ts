import type {
  FlowConnection,
  FlowDefinition,
  FlowNode,
  FlowNodeInput,
  FlowNodeOutput,
  FlowValidation,
} from '../flow-types';

/**
 * The definition as the form edits it. Nodes, inputs, outputs and conditions have a key, and
 * connections refer to those keys, so they follow when something gets a new name.
 */
export interface FlowDraft {
  nodes: DraftNode[];
  connections: DraftConnection[];
}

type Keyed<Item> = Item & { key: string };

export type DraftInput = Keyed<FlowNodeInput>;
export type DraftOutput = Keyed<FlowNodeOutput>;
export type DraftCondition = Keyed<{ name: string; expression?: string }>;

export interface DraftNode extends Omit<Keyed<FlowNode>, 'inputs' | 'outputs'> {
  inputs?: DraftInput[];
  outputs?: DraftOutput[];
  /** Of a Condition node, whose configuration holds them in the definition. */
  conditions?: DraftCondition[];
}

/**
 * A node with one of its outputs, inputs or conditions. Both are keys, or the name in the stored
 * definition when nothing has that name.
 */
export interface ConnectionEnd {
  node: string;
  port?: string;
}

export interface DraftConnection extends Omit<Keyed<FlowConnection>, 'source' | 'target'> {
  /** Null until it is chosen. */
  source: ConnectionEnd | null;
  target: ConnectionEnd | null;
}

export const CONDITIONAL = 'Conditional';
const DATA = 'Data';
/** No name in a definition can start with it. */
const KEY_PREFIX = '#';

let lastKeyNumber = 0;

export function newKey(): string {
  lastKeyNumber += 1;
  return `${KEY_PREFIX}${lastKeyNumber}`;
}

function isKey(reference: string): boolean {
  return reference.startsWith(KEY_PREFIX);
}

function withKeys<Item extends object>(items: readonly Item[]): Keyed<Item>[] {
  return items.map((item) => ({ ...item, key: newKey() }));
}

function withoutKeys<Item extends { key: string }>(items: readonly Item[]): Omit<Item, 'key'>[] {
  return items.map((item) => {
    const copy: Partial<Item> = { ...item };
    delete copy.key;
    return copy as Omit<Item, 'key'>;
  });
}

function conditionsOf(node: FlowNode): { name: string; expression?: string }[] | undefined {
  const condition = node.configuration?.condition as { conditions?: unknown } | undefined;
  return Array.isArray(condition?.conditions) ? condition.conditions : undefined;
}

function toDraftNode(node: FlowNode): DraftNode {
  const conditions = conditionsOf(node);
  return {
    ...node,
    key: newKey(),
    inputs: node.inputs && withKeys(node.inputs),
    outputs: node.outputs && withKeys(node.outputs),
    conditions: conditions && withKeys(conditions),
  };
}

type PortList = 'inputs' | 'outputs' | 'conditions';

function toEnd(
  nodes: readonly DraftNode[],
  nodeName: string,
  portList: PortList,
  portName: string | undefined,
): ConnectionEnd {
  const node = nodes.find(({ name }) => name === nodeName);
  const port = node?.[portList]?.find(({ name }) => name === portName);
  return { node: node?.key ?? nodeName, port: port?.key ?? portName };
}

export function toFlowDraft(definition: FlowDefinition): FlowDraft {
  const nodes = (definition.nodes ?? []).map(toDraftNode);
  const connections = (definition.connections ?? []).map((connection): DraftConnection => {
    const { source, target, configuration } = connection;
    return {
      ...connection,
      key: newKey(),
      source: configuration?.conditional
        ? toEnd(nodes, source, 'conditions', configuration.conditional.condition)
        : toEnd(nodes, source, 'outputs', configuration?.data?.sourceOutput),
      target: toEnd(nodes, target, 'inputs', configuration?.data?.targetInput),
    };
  });
  return { nodes, connections };
}

function toNode({ inputs, outputs, conditions, ...draftNode }: DraftNode): FlowNode {
  const [node] = withoutKeys([draftNode]);
  return {
    ...node!,
    ...(conditions && {
      configuration: {
        ...node!.configuration,
        condition: {
          ...(node!.configuration?.condition as object | undefined),
          conditions: withoutKeys(conditions),
        },
      },
    }),
    ...(inputs && { inputs: withoutKeys(inputs) }),
    ...(outputs && { outputs: withoutKeys(outputs) }),
  };
}

function portsOf(node: DraftNode | undefined): { key: string; name: string }[] {
  return [...(node?.inputs ?? []), ...(node?.outputs ?? []), ...(node?.conditions ?? [])];
}

export function findNode(draft: FlowDraft, end: ConnectionEnd): DraftNode | undefined {
  return draft.nodes.find(({ key }) => key === end.node);
}

/** The names that an end stands for, as the definition has them. */
export function namesOfEnd(
  draft: FlowDraft,
  end: ConnectionEnd | null,
): { node: string; port: string | undefined } {
  if (!end) return { node: '', port: undefined };
  const node = findNode(draft, end);
  const port = portsOf(node).find(({ key }) => key === end.port);
  return { node: node?.name ?? end.node, port: port?.name ?? end.port };
}

function toConnection(draft: FlowDraft, draftConnection: DraftConnection): FlowConnection {
  const source = namesOfEnd(draft, draftConnection.source);
  const target = namesOfEnd(draft, draftConnection.target);
  const [connection] = withoutKeys([draftConnection]);
  const { configuration } = connection!;
  return {
    ...connection!,
    source: source.node,
    target: target.node,
    ...(configuration?.data && {
      configuration: {
        ...configuration,
        data: {
          ...configuration.data,
          sourceOutput: source.port ?? '',
          targetInput: target.port ?? '',
        },
      },
    }),
    ...(configuration?.conditional && {
      configuration: {
        ...configuration,
        conditional: { ...configuration.conditional, condition: source.port ?? '' },
      },
    }),
  };
}

/** What `toFlowDraft` was given, with the changes made since. */
export function toFlowDefinition(draft: FlowDraft): FlowDefinition {
  return {
    nodes: draft.nodes.map(toNode),
    connections: draft.connections.map((connection) => toConnection(draft, connection)),
  };
}

/** An end whose output, input or condition is gone has to be chosen again. */
function withoutLostPort(draft: FlowDraft, end: ConnectionEnd | null): ConnectionEnd | null {
  if (!end?.port || !isKey(end.port)) return end;
  return portsOf(findNode(draft, end)).some(({ key }) => key === end.port) ? end : null;
}

export function updateNode(draft: FlowDraft, node: DraftNode): FlowDraft {
  const updated = {
    ...draft,
    nodes: draft.nodes.map((current) => (current.key === node.key ? node : current)),
  };
  return {
    ...updated,
    connections: draft.connections.map((connection) => ({
      ...connection,
      source: withoutLostPort(updated, connection.source),
      target: withoutLostPort(updated, connection.target),
    })),
  };
}

/** Also removes the connections of the node. */
export function removeNode(draft: FlowDraft, nodeKey: string): FlowDraft {
  return {
    nodes: draft.nodes.filter(({ key }) => key !== nodeKey),
    connections: draft.connections.filter(
      ({ source, target }) => source?.node !== nodeKey && target?.node !== nodeKey,
    ),
  };
}

/** For example "Prompt_1", which no other name in the list is. */
export function uniqueName(prefix: string, names: readonly string[]): string {
  let number = 1;
  while (names.includes(`${prefix}_${number}`)) number += 1;
  return `${prefix}_${number}`;
}

export function addConnection(draft: FlowDraft): FlowDraft {
  const names = draft.connections.map(({ name }) => name);
  return {
    ...draft,
    connections: [
      ...draft.connections,
      {
        key: newKey(),
        name: uniqueName('Connection', names),
        type: DATA,
        source: null,
        target: null,
        configuration: { data: { sourceOutput: '', targetInput: '' } },
      },
    ],
  };
}

export function removeConnection(draft: FlowDraft, connectionKey: string): FlowDraft {
  return {
    ...draft,
    connections: draft.connections.filter(({ key }) => key !== connectionKey),
  };
}

/** A condition leads to a node, an output to an input: the target of the other kind goes away. */
export function connectFrom(
  draft: FlowDraft,
  connection: DraftConnection,
  source: ConnectionEnd,
): DraftConnection {
  const isConditional = findNode(draft, source)?.conditions !== undefined;
  const type = isConditional ? CONDITIONAL : DATA;
  if (type === connection.type && connection.configuration) return { ...connection, source };
  return {
    ...connection,
    type,
    source,
    target: null,
    configuration: isConditional
      ? { conditional: { condition: '' } }
      : { data: { sourceOutput: '', targetInput: '' } },
  };
}

export function connectTo(connection: DraftConnection, target: ConnectionEnd): DraftConnection {
  if (connection.configuration) return { ...connection, target };
  return {
    ...connection,
    target,
    configuration:
      connection.type === CONDITIONAL
        ? { conditional: { condition: '' } }
        : { data: { sourceOutput: '', targetInput: '' } },
  };
}

export function updateConnection(draft: FlowDraft, connection: DraftConnection): FlowDraft {
  return {
    ...draft,
    connections: draft.connections.map((current) =>
      current.key === connection.key ? connection : current,
    ),
  };
}

export interface FlowIssues {
  /** By the key of a node or a connection. */
  byKey: ReadonlyMap<string, FlowValidation[]>;
  /** About the whole flow, or about something that the draft does not have. */
  general: FlowValidation[];
}

/** Call it with the draft that was validated: the messages go by its names. */
export function assignIssues(draft: FlowDraft, validations: readonly FlowValidation[]): FlowIssues {
  const byKey = new Map<string, FlowValidation[]>();
  const general: FlowValidation[] = [];
  for (const validation of validations) {
    const items = validation.node === null ? draft.connections : draft.nodes;
    const name = validation.node ?? validation.connection;
    const key = items.find((item) => item.name === name)?.key;
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), validation]);
    else general.push(validation);
  }
  return { byKey, general };
}
