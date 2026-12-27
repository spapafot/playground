import { CONDITIONAL, type DraftConnection, type DraftNode, type FlowDraft } from './flow-draft';
import { INPUT_NODE_TYPE, isDefaultCondition } from './node-types';
import { inlinePromptOf, promptArnOf } from './prompt-node';

/** Something in the form that has to be corrected before a save. */
export interface FlowProblem {
  /** The key of the node, input, condition or connection that has the field. */
  key: string;
  field: string;
  message: string;
  /** Where it is, for the JSON view, which has no fields. */
  place: string;
  value: string;
}

const NAME_PATTERN = /^[a-zA-Z](_?[0-9a-zA-Z]){1,50}$/;
const NAME_RULE = 'Use 2 or more letters, digits and single underscores, starting with a letter.';
const LAMBDA_ARN_PATTERN = /^arn:aws(-[^:]+)?:lambda:[a-z0-9-]+:\d{12}:function:[\w-]+(:[\w$-]+)?$/;

interface Named {
  key: string;
  name: string;
}

function nameProblems(items: readonly Named[], place: (item: Named) => string): FlowProblem[] {
  const names = items.map(({ name }) => name);
  return items.flatMap((item, index) => {
    const { key, name } = item;
    const message = !NAME_PATTERN.test(name)
      ? NAME_RULE
      : names.indexOf(name) < index
        ? 'This name is used twice.'
        : undefined;
    return message ? [{ key, field: 'name', message, place: place(item), value: name }] : [];
  });
}

function rangeMessage(node: DraftNode, field: 'temperature' | 'topP' | 'maxTokens') {
  const value = inlinePromptOf(node).inferenceConfiguration?.text?.[field];
  if (value === undefined) return undefined;
  if (field === 'maxTokens') {
    return Number.isInteger(value) && value >= 1
      ? undefined
      : 'Enter a whole number of at least 1.';
  }
  return value >= 0 && value <= 1 ? undefined : 'Enter a number from 0 to 1.';
}

/** The message and the value of each field that only one type of node has. */
function configurationChecks(node: DraftNode): [field: string, value: string, message?: string][] {
  switch (node.type) {
    case 'Prompt': {
      const promptArn = promptArnOf(node);
      if (promptArn !== null)
        return [['promptArn', promptArn, promptArn ? undefined : 'Choose a prompt.']];
      const { templateType, templateConfiguration, modelId, inferenceConfiguration } =
        inlinePromptOf(node);
      const text = templateConfiguration.text?.text ?? '';
      const isTextMissing = templateType === 'TEXT' && !text.trim();
      return [
        ['modelId', modelId, modelId ? undefined : 'Select a model.'],
        ['text', text, isTextMissing ? 'Enter a prompt message.' : undefined],
        ...(['temperature', 'topP', 'maxTokens'] as const).map(
          (field): [string, string, string | undefined] => [
            field,
            String(inferenceConfiguration?.text?.[field]),
            rangeMessage(node, field),
          ],
        ),
      ];
    }
    case 'LambdaFunction': {
      const { lambdaArn = '' } = (node.configuration?.lambdaFunction ?? {}) as {
        lambdaArn?: string;
      };
      const isValid = LAMBDA_ARN_PATTERN.test(lambdaArn);
      return [
        ['lambdaArn', lambdaArn, isValid ? undefined : 'Choose a function or enter its ARN.'],
      ];
    }
    case 'InlineCode': {
      const { code = '' } = (node.configuration?.inlineCode ?? {}) as { code?: string };
      return [['code', code, code.trim() ? undefined : 'Enter the code.']];
    }
    default:
      return [];
  }
}

function nodeProblems(node: DraftNode): FlowProblem[] {
  const place = `Node ${node.name}`;
  const { inputs = [], outputs = [], conditions = [] } = node;
  return [
    ...configurationChecks(node).flatMap(([field, value, message]) =>
      message ? [{ key: node.key, field, message, place, value }] : [],
    ),
    ...nameProblems(inputs, ({ name }) => `${place}, input ${name}`),
    ...nameProblems(outputs, ({ name }) => `${place}, output ${name}`),
    ...nameProblems(conditions, ({ name }) => `${place}, condition ${name}`),
    ...inputs
      .filter(({ expression }) => !expression.trim())
      .map(({ key, name, expression }) => ({
        key,
        field: 'expression',
        message: 'Enter an expression.',
        place: `${place}, input ${name}`,
        value: expression,
      })),
    ...conditions
      .filter((condition) => !isDefaultCondition(condition) && !condition.expression?.trim())
      .map(({ key, name }) => ({
        key,
        field: 'expression',
        message: 'Enter an expression.',
        place: `${place}, condition ${name}`,
        value: '',
      })),
  ];
}

function connectionProblems({ key, name, type, source, target }: DraftConnection): FlowProblem[] {
  const place = `Connection ${name}`;
  const targetMessage = type === CONDITIONAL ? 'Choose a node.' : 'Choose an input.';
  return [
    ...(source
      ? []
      : [{ key, field: 'source', message: 'Choose where it starts.', place, value: '' }]),
    ...(target ? [] : [{ key, field: 'target', message: targetMessage, place, value: '' }]),
  ];
}

/**
 * Only what Bedrock would refuse, or take without a word although the flow then has no clear
 * meaning, such as two nodes with one name. What the connections add up to is for Bedrock to say.
 */
function allProblems(draft: FlowDraft): FlowProblem[] {
  const [, ...moreInputNodes] = draft.nodes.filter(({ type }) => type === INPUT_NODE_TYPE);
  return [
    ...nameProblems(draft.nodes, ({ name }) => `Node ${name}`),
    ...moreInputNodes.map(({ key, name }) => ({
      key,
      field: 'type',
      message: 'A flow can have only one flow input node.',
      place: `Node ${name}`,
      value: name,
    })),
    ...draft.nodes.flatMap(nodeProblems),
    ...nameProblems(draft.connections, ({ name }) => `Connection ${name}`),
    ...draft.connections.flatMap(connectionProblems),
  ];
}

function isSameProblem(first: FlowProblem, second: FlowProblem): boolean {
  return (
    first.field === second.field &&
    first.message === second.message &&
    first.value === second.value &&
    (first.key === second.key || first.place === second.place)
  );
}

/** Without the ones of the stored definition that the user left alone: those must not block. */
export function findFlowProblems(draft: FlowDraft, stored: FlowDraft | null): FlowProblem[] {
  const problems = allProblems(draft);
  if (problems.length === 0 || !stored) return problems;
  const storedProblems = allProblems(stored);
  return problems.filter(
    (problem) => !storedProblems.some((storedProblem) => isSameProblem(problem, storedProblem)),
  );
}
