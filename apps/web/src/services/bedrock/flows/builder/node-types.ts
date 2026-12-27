import type { FlowNode, FlowNodeInput } from '../flow-types';
import { type DraftNode, type FlowDraft, toFlowDraft, uniqueName } from './flow-draft';

export const DATA_TYPES = ['String', 'Number', 'Boolean', 'Object', 'Array'] as const;
export const WHOLE_INPUT = '$.data';
export const DEFAULT_CONDITION = 'default';
export const MAX_INLINE_CODE_INPUTS = 5;
export const INPUT_NODE_TYPE = 'Input';

/** The one without an expression, which is true when no other condition is. */
export function isDefaultCondition({ name, expression }: { name: string; expression?: string }) {
  return name === DEFAULT_CONDITION && expression === undefined;
}

interface NodeTypeForm {
  /** The start of the name of a new node. */
  namePrefix: string;
  description: string;
  create: () => Pick<FlowNode, 'configuration' | 'inputs' | 'outputs'>;
  /** The inputs can be added, removed and renamed. */
  hasOwnInputs?: boolean;
  maxInputs?: number;
  /** Inputs and outputs whose type Bedrock prescribes. */
  fixedTypes?: readonly string[];
}

function wholeInput(name: string, type = 'String'): FlowNodeInput {
  return { name, type, expression: WHOLE_INPUT };
}

/** The node types that the form edits: the ones that the emulator runs. */
export const NODE_TYPE_FORMS: Partial<Record<string, NodeTypeForm>> = {
  [INPUT_NODE_TYPE]: {
    namePrefix: 'FlowInput',
    description: 'Where the flow starts. Passes on what the application sends.',
    create: () => ({
      configuration: { input: {} },
      outputs: [{ name: 'document', type: 'String' }],
    }),
  },
  Output: {
    namePrefix: 'FlowOutput',
    description: 'Returns its input to the application. A flow can have more than one.',
    create: () => ({ configuration: { output: {} }, inputs: [wholeInput('document')] }),
  },
  Prompt: {
    namePrefix: 'Prompt',
    description:
      'Sends a prompt to a model. No model runs in the emulator: the answer is a fixed notice.',
    fixedTypes: ['modelCompletion'],
    create: () => ({
      configuration: {
        prompt: {
          sourceConfiguration: {
            inline: {
              templateType: 'TEXT',
              templateConfiguration: { text: { text: '', inputVariables: [] } },
              modelId: '',
            },
          },
        },
      },
      inputs: [],
      outputs: [{ name: 'modelCompletion', type: 'String' }],
    }),
  },
  Condition: {
    namePrefix: 'Condition',
    description: 'Goes on with the nodes of the first condition that is true.',
    hasOwnInputs: true,
    create: () => ({
      configuration: {
        condition: {
          conditions: [{ name: 'Condition_1', expression: '' }, { name: DEFAULT_CONDITION }],
        },
      },
      inputs: [wholeInput('conditionInput')],
    }),
  },
  Iterator: {
    namePrefix: 'Iterator',
    description: 'Runs the nodes after it once for each item of an array.',
    fixedTypes: ['array', 'arraySize'],
    create: () => ({
      configuration: { iterator: {} },
      inputs: [wholeInput('array', 'Array')],
      outputs: [
        { name: 'arrayItem', type: 'String' },
        { name: 'arraySize', type: 'Number' },
      ],
    }),
  },
  Collector: {
    namePrefix: 'Collector',
    description: 'Puts the results of an iteration back into one array.',
    fixedTypes: ['arraySize', 'collectedArray'],
    create: () => ({
      configuration: { collector: {} },
      inputs: [wholeInput('arrayItem'), wholeInput('arraySize', 'Number')],
      outputs: [{ name: 'collectedArray', type: 'Array' }],
    }),
  },
  LambdaFunction: {
    namePrefix: 'LambdaFunction',
    description: 'Calls a Lambda function, which finds the inputs in event.node.inputs.',
    hasOwnInputs: true,
    create: () => ({
      configuration: { lambdaFunction: { lambdaArn: '' } },
      inputs: [wholeInput('codeHookInput')],
      outputs: [{ name: 'functionResponse', type: 'Object' }],
    }),
  },
  InlineCode: {
    namePrefix: 'InlineCode',
    description: 'Runs Python code. The value of its last expression is the response.',
    hasOwnInputs: true,
    maxInputs: MAX_INLINE_CODE_INPUTS,
    create: () => ({
      configuration: { inlineCode: { code: '', language: 'Python_3' } },
      inputs: [wholeInput('codeInput')],
      outputs: [{ name: 'response', type: 'String' }],
    }),
  },
};

function draftNode(node: FlowNode): DraftNode {
  return toFlowDraft({ nodes: [node] }).nodes[0]!;
}

export function addNode(draft: FlowDraft, type: string): { draft: FlowDraft; nodeKey: string } {
  const form = NODE_TYPE_FORMS[type]!;
  const names = draft.nodes.map(({ name }) => name);
  const node = draftNode({ name: uniqueName(form.namePrefix, names), type, ...form.create() });
  return { draft: { ...draft, nodes: [...draft.nodes, node] }, nodeKey: node.key };
}

/** What a new flow starts with, as in the console; the user has to choose the model. */
export function starterDraft(): FlowDraft {
  const [input, prompt, output] = [INPUT_NODE_TYPE, 'Prompt', 'Output'].map((type) => ({
    type,
    ...NODE_TYPE_FORMS[type]!.create(),
  }));
  return toFlowDraft({
    nodes: [
      { ...input!, name: 'FlowInput' },
      {
        ...prompt!,
        name: 'Prompt_1',
        inputs: [wholeInput('topic')],
        configuration: {
          prompt: {
            sourceConfiguration: {
              inline: {
                templateType: 'TEXT',
                templateConfiguration: {
                  text: {
                    text: 'Write a short summary of {{topic}}.',
                    inputVariables: [{ name: 'topic' }],
                  },
                },
                modelId: '',
              },
            },
          },
        },
      },
      { ...output!, name: 'FlowOutput' },
    ],
    connections: [
      {
        name: 'Connection_1',
        type: 'Data',
        source: 'FlowInput',
        target: 'Prompt_1',
        configuration: { data: { sourceOutput: 'document', targetInput: 'topic' } },
      },
      {
        name: 'Connection_2',
        type: 'Data',
        source: 'Prompt_1',
        target: 'FlowOutput',
        configuration: { data: { sourceOutput: 'modelCompletion', targetInput: 'document' } },
      },
    ],
  });
}
