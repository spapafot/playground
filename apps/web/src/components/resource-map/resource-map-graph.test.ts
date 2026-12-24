import { describe, expect, it } from 'vitest';

import {
  connectedNodeIds,
  groupNodes,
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

describe('groupNodes', () => {
  it('should keep the nodes of one group together and those without a group apart', () => {
    const nodes = [
      { ...createNode('a'), group: 'zone-1' },
      { ...createNode('b'), group: 'zone-1' },
      { ...createNode('c'), group: 'zone-2' },
      createNode('d'),
    ];

    expect(
      groupNodes(nodes).map((group) => [group.heading, group.nodes.map((node) => node.id)]),
    ).toEqual([
      ['zone-1', ['a', 'b']],
      ['zone-2', ['c']],
      [undefined, ['d']],
    ]);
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
