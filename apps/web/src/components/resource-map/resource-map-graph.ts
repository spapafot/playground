import type { ReactNode } from 'react';

/** A resource map as data: columns of nodes and the edges between them. */

export interface GraphNode {
  /** Unique in the whole map. */
  id: string;
  label: string;
  /** The line under the node. */
  detail: string | null;
  /** The resource's page, where there is one. */
  href: string | null;
  /** What the link says it opens; the label when missing. */
  linkName?: string;
  /** The heading the node is under. The nodes of a group follow each other. */
  group?: string;
  /** A mark before the label: a green circle for public, a blue square for private. */
  badge?: { text: string; kind: 'public' | 'private' };
  /** A state above the detail, for example the health of a target. */
  status?: { type: 'success' | 'error' | 'warning' | 'info' | 'pending' | 'stopped'; text: string };
}

export interface GraphColumn {
  title: string;
  /** Adds the number of nodes to the title. */
  showCount?: boolean;
  description?: string;
  /** A control next to the title. */
  titleAction?: ReactNode;
  nodes: readonly GraphNode[];
  /** Shown when the column has no nodes. */
  empty?: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  /** Drawn only while it is part of the highlighted chain. */
  onlyWhenHighlighted?: boolean;
}

export interface ResourceMapGraphModel {
  columns: readonly GraphColumn[];
  edges: readonly GraphEdge[];
}

export interface NodeGroup {
  heading: string | undefined;
  nodes: GraphNode[];
}

/** The nodes of a column under their headings, in the order they come. */
export function groupNodes(nodes: readonly GraphNode[]): NodeGroup[] {
  const groups: NodeGroup[] = [];
  for (const node of nodes) {
    const last = groups.at(-1);
    if (last && last.heading === node.group) last.nodes.push(node);
    else groups.push({ heading: node.group, nodes: [node] });
  }
  return groups;
}

function reachable(start: string, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const pending = [start];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    for (const neighbour of next(id)) {
      if (seen.has(neighbour)) continue;
      seen.add(neighbour);
      pending.push(neighbour);
    }
  }
  return seen;
}

/** The chain of a node: itself, everything it leads to and everything that leads to it. */
export function connectedNodeIds(edges: readonly GraphEdge[], nodeId: string): Set<string> {
  const downstream = reachable(nodeId, (id) =>
    edges.filter((edge) => edge.from === id).map((edge) => edge.to),
  );
  const upstream = reachable(nodeId, (id) =>
    edges.filter((edge) => edge.to === id).map((edge) => edge.from),
  );
  return new Set([nodeId, ...downstream, ...upstream]);
}

/** The part of the map that the given nodes are connected to. */
export function onlyConnectedTo(
  model: ResourceMapGraphModel,
  nodeIds: readonly string[],
): ResourceMapGraphModel {
  const kept = new Set(nodeIds.flatMap((id) => [...connectedNodeIds(model.edges, id)]));
  return {
    columns: model.columns.map((column) => ({
      ...column,
      nodes: column.nodes.filter((node) => kept.has(node.id)),
    })),
    edges: model.edges.filter((edge) => kept.has(edge.from) && kept.has(edge.to)),
  };
}
