import { describe, expect, it } from 'vitest';

import {
  connectedNodeIds,
  onlyConnectedTo,
  type ResourceMapGraphModel,
} from './resource-map-graph';

function createNode(id: string) {
  return { id, label: id, detail: null, href: null };
}

/** a leads to b and c; only b leads on, to d. */
const MODEL: ResourceMapGraphModel = {
  columns: [
    { title: 'First', empty: 'None', nodes: [createNode('a')] },
    { title: 'Second', empty: 'None', nodes: [createNode('b'), createNode('c')] },
    { title: 'Third', empty: 'None', nodes: [createNode('d')] },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'a', to: 'c' },
    { from: 'b', to: 'd' },
  ],
};

describe('connectedNodeIds', () => {
  it('should follow the edges in both directions without the siblings', () => {
    expect([...connectedNodeIds(MODEL.edges, 'b')].sort()).toEqual(['a', 'b', 'd']);
  });

  it('should end when the edges form a circle', () => {
    const edges = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'a' },
    ];

    expect([...connectedNodeIds(edges, 'a')].sort()).toEqual(['a', 'b']);
  });
});

describe('onlyConnectedTo', () => {
  it('should keep the chain of the given nodes and its edges', () => {
    const { columns, edges } = onlyConnectedTo(MODEL, ['d']);

    expect(columns.map((column) => column.nodes.map((node) => node.id))).toEqual([
      ['a'],
      ['b'],
      ['d'],
    ]);
    expect(edges).toEqual([
      { from: 'a', to: 'b' },
      { from: 'b', to: 'd' },
    ]);
  });
});
