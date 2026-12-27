import type {
  Message,
  PromptInputVariable,
  PromptTemplateConfiguration,
  SystemContentBlock,
} from '@aws-sdk/client-bedrock-agent';
import type { PromptTemplateInput } from './prompt-schemas.js';

const VARIABLE_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g;
const HTTP_BAD_REQUEST = 400;

export interface PromptMessageDto {
  role: string;
  text: string;
}

export interface PromptTemplateDto {
  /** A TEXT prompt has one user message. */
  type: string;
  system: string;
  messages: PromptMessageDto[];
  /** The names in double curly braces. */
  variables: string[];
  /** Images, documents, tool calls or cache points between the texts, which the form can't show. */
  hasOtherContent: boolean;
  /** Only for a TEXT prompt: its text is cached up to this point. */
  hasCachePoint: boolean;
}

/** The variables of the texts, each name once, in the order they appear. */
export function variablesIn(texts: readonly string[]): string[] {
  const names = texts.flatMap((text) =>
    [...text.matchAll(VARIABLE_PATTERN)].map((match) => match[1] ?? ''),
  );
  return [...new Set(names)];
}

function toInputVariables(template: PromptTemplateInput): PromptInputVariable[] {
  return variablesIn([template.system, ...template.messages.map((message) => message.text)]).map(
    (name) => ({ name }),
  );
}

function isOneText(blocks: readonly { text?: string }[]): boolean {
  return blocks.length === 1 && blocks[0]?.text !== undefined;
}

function joinTexts(blocks: readonly { text?: string }[]): string {
  return blocks.flatMap((block) => (block.text === undefined ? [] : [block.text])).join('\n');
}

export function toPromptTemplateDto(
  type: string,
  configuration: PromptTemplateConfiguration | undefined,
): PromptTemplateDto | null {
  if (configuration?.text) {
    const { text = '', inputVariables = [] } = configuration.text;
    return {
      type,
      system: '',
      messages: [{ role: 'user', text }],
      variables: inputVariables.map((variable) => variable.name ?? ''),
      hasOtherContent: false,
      hasCachePoint: configuration.text.cachePoint !== undefined,
    };
  }
  if (configuration?.chat) {
    const { messages = [], system = [], inputVariables = [] } = configuration.chat;
    return {
      type,
      system: joinTexts(system),
      messages: messages.map((message) => ({
        role: message.role ?? '',
        text: joinTexts(message.content ?? []),
      })),
      variables: inputVariables.map((variable) => variable.name ?? ''),
      hasOtherContent:
        messages.some((message) => !isOneText(message.content ?? [])) ||
        (system.length > 0 && !isOneText(system)),
      hasCachePoint: false,
    };
  }
  return null;
}

export function promptValidationError(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ValidationException',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

/**
 * The template that a save stores. A text prompt stays one while a single user message is enough
 * for it. Its cache point and the tools of a chat prompt are not part of the form and stay.
 */
export function editedTemplate(
  template: PromptTemplateInput,
  stored: PromptTemplateConfiguration | undefined,
): PromptTemplateConfiguration {
  if (toPromptTemplateDto('', stored)?.hasOtherContent) {
    throw promptValidationError(
      'The messages of this prompt hold content other than text, such as images or cache points. Playground cannot change them.',
    );
  }
  const inputVariables = toInputVariables(template);
  const [first] = template.messages;
  const isSingleText = template.messages.length === 1 && first?.role === 'user' && !template.system;
  if (isSingleText && !stored?.chat) {
    return { text: { ...stored?.text, text: first.text, inputVariables } };
  }
  if (stored?.text?.cachePoint) {
    throw promptValidationError(
      'This prompt has a cache point. Playground can keep it only while the prompt is a single user message without a system prompt.',
    );
  }
  const messages: Message[] = template.messages.map(({ role, text }) => ({
    role,
    content: [{ text }],
  }));
  const system: SystemContentBlock[] | undefined = template.system
    ? [{ text: template.system }]
    : undefined;
  return { chat: { ...stored?.chat, messages, system, inputVariables } };
}
