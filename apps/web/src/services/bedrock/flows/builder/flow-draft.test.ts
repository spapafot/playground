import { describe, expect, it } from 'vitest';

import type { FlowDefinition } from '../flow-types';
import { DEFINITION } from '../flow-test-data';
import {
  addConnection,
  assignIssues,
  connectFrom,
  type FlowDraft,
  removeNode,
  toFlowDefinition,
  toFlowDraft,
  updateNode,
} from './flow-draft';
import { parseFlowDefinition } from './flow-json';
import { findFlowProblems } from './flow-problems';
import { addNode, starterDraft } from './node-types';
import { withPromptText, withVariablesOfText } from './prompt-node';

/** With what the form cannot edit, and with references to things that do not exist. */
const ODD_DEFINITION: FlowDefinition = {
  nodes: [
    ...DEFINITION.nodes!,
    { name: 'Store', type: 'Storage', configuration: { storage: { serviceConfiguration: {} } } },
    {
      name: 'Check',
      type: 'Condition',
      configuration: {
        condition: { conditions: [{ name: 'big', expression: 'size > 3' }, { name: 'default' }] },
      },
      inputs: [{ name: 'size', type: 'Number', expression: '$.data' }],
    },
  ],
  connections: [
    ...DEFINITION.connections!,
    {
      name: 'ToNobody',
      type: 'Data',
      source: 'Nobody',
      target: 'FlowOutput',
      configuration: { data: { sourceOutput: 'nothing', targetInput: 'unknown' } },
    },
    {
      name: 'WhenBig',
      type: 'Conditional',
      source: 'Check',
      target: 'FlowOutput',
      configuration: { conditional: { condition: 'big' } },
    },
    { name: 'Bare', type: 'Data', source: 'FlowInput', target: 'Store' },
  ],
};

function nodeNamed(draft: FlowDraft, name: string) {
  return draft.nodes.find((node) => node.name === name)!;
}

describe('flow draft', () => {
  it('should give back exactly the stored definition when nothing was edited', () => {
    expect(toFlowDefinition(toFlowDraft(ODD_DEFINITION))).toStrictEqual(ODD_DEFINITION);
  });

  it('should keep members that the form does not know', () => {
    // Arrange
    const definition = { nodes: [{ ...DEFINITION.nodes![0]!, inputss: [] }], connections: [] };

    // Act
    const result = toFlowDefinition(toFlowDraft(definition));

    // Assert
    expect(result).toStrictEqual(definition);
  });

  it('should let the connections follow a renamed node, output and condition', () => {
    // Arrange
    const draft = toFlowDraft(ODD_DEFINITION);
    const input = nodeNamed(draft, 'FlowInput');
    const check = nodeNamed(draft, 'Check');

    // Act
    const renamedInput = updateNode(draft, {
      ...input,
      name: 'Start',
      outputs: input.outputs!.map((output) => ({ ...output, name: 'text' })),
    });
    const { connections } = toFlowDefinition(
      updateNode(renamedInput, {
        ...check,
        conditions: check.conditions!.map((condition) =>
          condition.name === 'big' ? { ...condition, name: 'large' } : condition,
        ),
      }),
    );

    // Assert
    expect(connections![0]).toMatchObject({
      source: 'Start',
      configuration: { data: { sourceOutput: 'text', targetInput: 'document' } },
    });
    expect(connections![2]).toMatchObject({
      source: 'Check',
      configuration: { conditional: { condition: 'large' } },
    });
  });

  it('should ask for a new target when the input of a connection is gone', () => {
    // Arrange
    const draft = toFlowDraft(DEFINITION);

    // Act
    const edited = updateNode(draft, { ...nodeNamed(draft, 'FlowOutput'), inputs: [] });

    // Assert
    expect(edited.connections[0]!.target).toBeNull();
    expect(findFlowProblems(edited, draft).map(({ field, message }) => [field, message])).toEqual([
      ['target', 'Choose an input.'],
    ]);
  });

  it('should remove the connections of a removed node', () => {
    // Arrange
    const draft = toFlowDraft(ODD_DEFINITION);

    // Act
    const { connections } = removeNode(draft, nodeNamed(draft, 'Check').key);

    // Assert
    expect(connections.map(({ name }) => name)).toEqual(['InputToOutput', 'ToNobody', 'Bare']);
  });

  it('should make a connection from a condition conditional and drop its input', () => {
    // Arrange
    const draft = addConnection(toFlowDraft(ODD_DEFINITION));
    const connection = draft.connections[0]!;
    const check = nodeNamed(draft, 'Check');

    // Act
    const changed = connectFrom(draft, connection, {
      node: check.key,
      port: check.conditions![1]!.key,
    });

    // Assert
    expect(draft.connections.at(-1)).toMatchObject({ name: 'Connection_1', source: null });
    expect(changed).toMatchObject({ type: 'Conditional', target: null });
  });

  it('should assign the messages to the nodes and connections that they name', () => {
    // Arrange
    const draft = toFlowDraft(DEFINITION);
    const message = { severity: 'Error', message: 'Wrong.', cause: null };
    const aboutNode = { ...message, node: 'FlowOutput', connection: null };
    const aboutConnection = { ...message, node: null, connection: 'InputToOutput' };
    const aboutFlow = { ...message, node: null, connection: null };

    // Act
    const { byKey, general } = assignIssues(draft, [aboutNode, aboutConnection, aboutFlow]);

    // Assert
    expect(byKey.get(nodeNamed(draft, 'FlowOutput').key)).toEqual([aboutNode]);
    expect(byKey.get(draft.connections[0]!.key)).toEqual([aboutConnection]);
    expect(general).toEqual([aboutFlow]);
  });
});

describe('flow problems', () => {
  it('should ask only for the model in a new flow', () => {
    expect(findFlowProblems(starterDraft(), null).map(({ message }) => message)).toEqual([
      'Select a model.',
    ]);
  });

  it('should refuse a second flow input node and a name that is used twice', () => {
    // Arrange
    const stored = toFlowDraft(DEFINITION);
    const { draft, nodeKey } = addNode(stored, 'Input');
    const edited = updateNode(draft, {
      ...draft.nodes.find(({ key }) => key === nodeKey)!,
      name: 'FlowInput',
    });

    // Act
    const problems = findFlowProblems(edited, stored);

    // Assert
    expect(problems.map(({ message }) => message)).toEqual([
      'This name is used twice.',
      'A flow can have only one flow input node.',
    ]);
  });

  it('should let stored problems pass until the user touches them', () => {
    // Arrange
    const [input, output] = DEFINITION.nodes!;
    const twice = { nodes: [input!, output!, output!], connections: [] };
    const stored = toFlowDraft(twice);
    // The JSON view builds the draft again, with other keys
    const rebuilt = toFlowDraft(twice);
    const third = rebuilt.nodes[2]!;

    // Act
    const untouched = findFlowProblems(rebuilt, stored);
    const touched = findFlowProblems(updateNode(rebuilt, { ...third, name: 'x' }), stored);

    // Assert
    expect(untouched).toEqual([]);
    expect(touched).toHaveLength(1);
  });
});

describe('prompt node', () => {
  function promptOf(draft: FlowDraft) {
    return draft.nodes.find(({ type }) => type === 'Prompt')!;
  }

  it('should keep the connection of a variable that got a new name', () => {
    // Arrange
    const draft = starterDraft();
    const renamed = withPromptText(promptOf(draft), 'Summarize {{subject}} for {{reader}}.');

    // Act
    const { nodes, connections } = toFlowDefinition(
      updateNode(draft, withVariablesOfText(renamed)),
    );

    // Assert
    expect(nodes![1]!.inputs!.map(({ name }) => name)).toEqual(['subject', 'reader']);
    expect(connections![0]!.configuration!.data!.targetInput).toBe('subject');
    expect(JSON.stringify(nodes![1]!.configuration)).toContain(
      '"inputVariables":[{"name":"subject"},{"name":"reader"}]',
    );
  });

  it('should keep the inputs that are left when a variable is removed', () => {
    // Arrange
    const twoInputs = withVariablesOfText(
      withPromptText(promptOf(starterDraft()), '{{topic}} {{reader}}'),
    );
    const readerKey = twoInputs.inputs![1]!.key;

    // Act
    const { inputs } = withVariablesOfText(withPromptText(twoInputs, 'For {{reader}}'));

    // Assert
    expect(inputs).toEqual([expect.objectContaining({ key: readerKey, name: 'reader' })]);
  });
});

describe('parseFlowDefinition', () => {
  it.each([
    ['text that is not JSON', '{', /^Invalid JSON/],
    ['a list', '[]', /JSON object with nodes and connections/],
    ['a node without a type', '{"nodes":[{"name":"A"}]}', /^Each node needs/],
    ['a connection without a target', '{"connections":[{"name":"A"}]}', /^Each connection needs/],
    [
      'conditions that are not a list',
      '{"nodes":[{"name":"A","type":"Condition","configuration":{"condition":{"conditions":[1]}}}]}',
      /^Each node needs/,
    ],
  ])('should refuse %s', (_case, text, message) => {
    expect(parseFlowDefinition(text).error).toMatch(message);
  });

  it('should take a stored definition', () => {
    expect(parseFlowDefinition(JSON.stringify(ODD_DEFINITION)).definition).toEqual(ODD_DEFINITION);
  });
});
