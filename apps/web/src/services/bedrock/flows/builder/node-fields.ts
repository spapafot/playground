import type { DraftNode } from './flow-draft';

/** The message for a field of a node, input, condition or connection, by its key. */
export type ErrorOf = (key: string, field: string) => string | undefined;

export interface NodeFieldsProps {
  node: DraftNode;
  errorOf: ErrorOf;
  /** Takes an update, as a field can finish loading after the node changed again. */
  onChange: (update: (node: DraftNode) => DraftNode) => void;
}

/** Replaces one member of a node's configuration, such as "lambdaFunction". */
export function withConfiguration(node: DraftNode, member: string, changes: object): DraftNode {
  const current = node.configuration?.[member] as object | undefined;
  return {
    ...node,
    configuration: { ...node.configuration, [member]: { ...current, ...changes } },
  };
}

export function replaceItem<Item extends { key: string }>(
  items: readonly Item[] | undefined,
  key: string,
  changes: Partial<Item>,
): Item[] {
  return (items ?? []).map((item) => (item.key === key ? { ...item, ...changes } : item));
}
