import { variablesIn } from '../../prompt-management/prompt-form';
import { type DraftInput, type DraftNode, newKey } from './flow-draft';
import { WHOLE_INPUT } from './node-types';

/** The parts of the prompt configuration that the form edits; the rest is kept as it is. */
interface InlinePrompt {
  templateType: string;
  templateConfiguration: { text?: { text?: string; inputVariables?: { name: string }[] } };
  modelId: string;
  inferenceConfiguration?: { text?: InferenceParameters };
}

export interface InferenceParameters {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
}

interface PromptConfiguration {
  sourceConfiguration?: { resource?: { promptArn: string }; inline?: InlinePrompt };
}

const EMPTY_INLINE_PROMPT: InlinePrompt = {
  templateType: 'TEXT',
  templateConfiguration: { text: { text: '', inputVariables: [] } },
  modelId: '',
};

function configurationOf(node: DraftNode): PromptConfiguration {
  return (node.configuration?.prompt ?? {}) as PromptConfiguration;
}

/** The ARN of a prompt from Prompt Management; null when the node defines its own. */
export function promptArnOf(node: DraftNode): string | null {
  return configurationOf(node).sourceConfiguration?.resource?.promptArn ?? null;
}

export function inlinePromptOf(node: DraftNode): InlinePrompt {
  return configurationOf(node).sourceConfiguration?.inline ?? EMPTY_INLINE_PROMPT;
}

function withSource(
  node: DraftNode,
  sourceConfiguration: PromptConfiguration['sourceConfiguration'],
): DraftNode {
  return {
    ...node,
    configuration: {
      ...node.configuration,
      prompt: { ...configurationOf(node), sourceConfiguration },
    },
  };
}

export function withInlinePrompt(node: DraftNode, changes: Partial<InlinePrompt>): DraftNode {
  return withSource(node, { inline: { ...inlinePromptOf(node), ...changes } });
}

export function withPromptText(node: DraftNode, text: string): DraftNode {
  const { templateConfiguration } = inlinePromptOf(node);
  return withInlinePrompt(node, {
    templateConfiguration: {
      ...templateConfiguration,
      text: { ...templateConfiguration.text, text },
    },
  });
}

export function withInferenceParameter(
  node: DraftNode,
  parameter: keyof InferenceParameters,
  value: number | undefined,
): DraftNode {
  const { inferenceConfiguration } = inlinePromptOf(node);
  const parameters = { ...inferenceConfiguration?.text, [parameter]: value };
  if (value === undefined) delete parameters[parameter];
  return withInlinePrompt(node, {
    inferenceConfiguration:
      Object.keys(parameters).length > 0
        ? { ...inferenceConfiguration, text: parameters }
        : undefined,
  });
}

/**
 * One input per variable. An input keeps its key, and with it its connection, when its variable
 * only got a new name: that is the one at the same place which no other variable goes by.
 */
export function inputsForVariables(
  inputs: readonly DraftInput[],
  variables: readonly string[],
): DraftInput[] {
  return variables.map((name, index) => {
    const sameName = inputs.find((input) => input.name === name);
    if (sameName) return sameName;
    const samePlace = inputs[index];
    if (samePlace && !variables.includes(samePlace.name)) return { ...samePlace, name };
    return { key: newKey(), name, type: 'String', expression: WHOLE_INPUT };
  });
}

/** Call it when the text is complete: half a variable name would cut its connection. */
export function withVariablesOfText(node: DraftNode): DraftNode {
  const { templateConfiguration } = inlinePromptOf(node);
  const variables = variablesIn({
    system: '',
    messages: [{ role: 'user', text: templateConfiguration.text?.text ?? '' }],
  });
  return {
    ...withInlinePrompt(node, {
      templateConfiguration: {
        ...templateConfiguration,
        text: {
          ...templateConfiguration.text,
          inputVariables: variables.map((name) => ({ name })),
        },
      },
    }),
    inputs: inputsForVariables(node.inputs ?? [], variables),
  };
}

export function withManagedPrompt(
  node: DraftNode,
  promptArn: string,
  variables: readonly string[],
): DraftNode {
  return {
    ...withSource(node, { resource: { promptArn } }),
    inputs: inputsForVariables(node.inputs ?? [], variables),
  };
}
