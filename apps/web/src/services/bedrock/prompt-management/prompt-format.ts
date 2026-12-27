import type { PromptCaching, ToolChoice, ToolDefinition } from '../catalog/catalog-types';

export const OTHER_CONTENT_TEXT =
  'The messages hold content other than text, such as images or cache points. Playground shows only the text and cannot change these messages.';

interface CachingOption {
  value: PromptCaching;
  label: string;
  description: string;
}

/** Texts from the console steps in the AWS documentation. */
export const CACHING_OPTIONS: readonly CachingOption[] = [
  { value: 'NONE', label: 'None', description: 'No prompt caching is done.' },
  { value: 'TOOLS', label: 'Tools', description: 'Only tools in the prompt are cached.' },
  {
    value: 'SYSTEM',
    label: 'Tools, system instructions',
    description: 'Tools and system instructions in the prompt are cached.',
  },
  {
    value: 'MESSAGES',
    label: 'Tools, system instructions, and messages',
    description:
      'Tools, system instructions, and messages (user and assistant) in the prompt are cached.',
  },
];

export function cachingLabel(caching: PromptCaching): string {
  return CACHING_OPTIONS.find((option) => option.value === caching)?.label ?? caching;
}

export function toolChoiceLabel(toolChoice: ToolChoice): string {
  switch (toolChoice.type) {
    case 'auto':
      return 'Auto';
    case 'any':
      return 'Any';
    case 'tool':
      return toolChoice.name;
  }
}

/** The definitions as JSON, without the fields that a tool does not have. */
export function toolsText(tools: readonly ToolDefinition[]): string {
  const definitions = tools.map(({ name, description, inputSchema, strict }) => ({
    name,
    description: description ?? undefined,
    inputSchema,
    strict: strict ?? undefined,
  }));
  return JSON.stringify(definitions, null, 2);
}

export function roleLabel(role: string): string {
  return role === 'assistant' ? 'Assistant' : 'User';
}
