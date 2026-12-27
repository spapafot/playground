import { isDeepStrictEqual } from 'node:util';
import type {
  ChatPromptTemplateConfiguration,
  PromptInputVariable,
  PromptTemplateConfiguration,
  ToolConfiguration,
} from '@aws-sdk/client-bedrock-agent';
import {
  type CachedParts,
  cachedPartsOf,
  type PromptCaching,
  type ToolConfigurationInput,
  toToolConfiguration,
  toToolConfigurationDto,
  withCachePoint,
} from '../shared/tool-configuration.js';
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
  /**
   * Images, documents, tool calls or cache points between the texts, which the form can't show. A
   * cache point after the system prompt or the last message is not one of them: see promptCaching.
   */
  hasOtherContent: boolean;
}

/** The parts of the template that a save replaces, each as a whole. */
export interface TemplateEdits {
  template?: PromptTemplateInput;
  toolConfiguration?: ToolConfigurationInput;
  caching?: PromptCaching;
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

interface PromptBlock {
  text?: string;
  cachePoint?: unknown;
}

function isOneText(blocks: readonly PromptBlock[]): boolean {
  return blocks.length === 1 && blocks[0]?.text !== undefined;
}

function withoutLastCachePoint(blocks: readonly PromptBlock[]): readonly PromptBlock[] {
  return blocks.at(-1)?.cachePoint ? blocks.slice(0, -1) : blocks;
}

function joinTexts(blocks: readonly PromptBlock[]): string {
  return blocks.flatMap((block) => (block.text === undefined ? [] : [block.text])).join('\n');
}

function hasOtherContent({ messages = [], system = [] }: Partial<ChatPromptTemplateConfiguration>) {
  const lastIndex = messages.length - 1;
  const systemTexts = withoutLastCachePoint(system);
  return (
    messages.some(({ content = [] }, index) =>
      index === lastIndex ? !isOneText(withoutLastCachePoint(content)) : !isOneText(content),
    ) ||
    (systemTexts.length > 0 && !isOneText(systemTexts))
  );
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
      hasOtherContent: hasOtherContent(configuration.chat),
    };
  }
  return null;
}

function hasCachePoint(blocks: readonly { cachePoint?: unknown }[] | undefined): boolean {
  return blocks?.some((block) => block.cachePoint) ?? false;
}

function storedCachePoints(configuration: PromptTemplateConfiguration | undefined): CachedParts {
  const { text, chat } = configuration ?? {};
  return {
    TOOLS: hasCachePoint(chat?.toolConfiguration?.tools),
    SYSTEM: hasCachePoint(chat?.system),
    MESSAGES:
      text?.cachePoint !== undefined ||
      (chat?.messages?.some(({ content }) => hasCachePoint(content)) ?? false),
  };
}

/** A cache point covers all that comes before it, so the last one says what is cached. */
export function promptCaching(
  configuration: PromptTemplateConfiguration | undefined,
): PromptCaching {
  const cachePoints = storedCachePoints(configuration);
  if (cachePoints.MESSAGES) return 'MESSAGES';
  if (cachePoints.SYSTEM) return 'SYSTEM';
  return cachePoints.TOOLS ? 'TOOLS' : 'NONE';
}

export function promptValidationError(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ValidationException',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

/** The conversation of the stored prompt, also when it is a text prompt. */
function storedChat({
  text,
  chat,
}: PromptTemplateConfiguration): ChatPromptTemplateConfiguration | undefined {
  if (chat) return chat;
  if (!text) return undefined;
  const isCached = text.cachePoint !== undefined;
  return {
    messages: [{ role: 'user', content: withCachePoint([{ text: text.text ?? '' }], isCached) }],
    inputVariables: text.inputVariables,
  };
}

function editedChat(
  template: PromptTemplateInput,
  stored: ChatPromptTemplateConfiguration | undefined,
): ChatPromptTemplateConfiguration {
  if (stored && hasOtherContent(stored)) {
    throw promptValidationError(
      'The messages of this prompt hold content other than text, such as images or cache points. Playground cannot change them.',
    );
  }
  return {
    ...stored,
    messages: template.messages.map(({ role, text }) => ({ role, content: [{ text }] })),
    system: template.system ? [{ text: template.system }] : undefined,
    inputVariables: toInputVariables(template),
  };
}

function withCachedTexts(
  chat: ChatPromptTemplateConfiguration,
  cached: CachedParts,
): ChatPromptTemplateConfiguration {
  const messages = chat.messages ?? [];
  const lastIndex = messages.length - 1;
  return {
    ...chat,
    messages: messages.map((message, index) => ({
      ...message,
      content: withCachePoint(message.content ?? [], index === lastIndex && cached.MESSAGES),
    })),
    system: chat.system && withCachePoint(chat.system, cached.SYSTEM),
  };
}

function withCachedTools(
  chat: ChatPromptTemplateConfiguration,
  cached: CachedParts,
): ChatPromptTemplateConfiguration {
  const tools = withCachePoint(chat.toolConfiguration?.tools ?? [], cached.TOOLS);
  return {
    ...chat,
    toolConfiguration: tools.length > 0 ? { ...chat.toolConfiguration, tools } : undefined,
  };
}

function editedTools(
  desired: ToolConfigurationInput,
  stored: ToolConfiguration | undefined,
): ToolConfiguration | undefined {
  const configuration = toToolConfiguration(desired);
  const isSameChoice = isDeepStrictEqual(
    desired.toolChoice,
    toToolConfigurationDto(stored).toolChoice,
  );
  return (
    configuration && {
      ...configuration,
      toolChoice: stored && isSameChoice ? stored.toolChoice : configuration.toolChoice,
    }
  );
}

/** Undefined for a prompt that needs more than one user message. */
function toTextPrompt(
  { messages = [], system, toolConfiguration, inputVariables }: ChatPromptTemplateConfiguration,
  cached: CachedParts,
): PromptTemplateConfiguration | undefined {
  const [first] = messages;
  const isSingleText = messages.length === 1 && first?.role === 'user' && !system?.length;
  if (!isSingleText || toolConfiguration) return undefined;
  return {
    text: {
      text: joinTexts(first.content ?? []),
      inputVariables,
      cachePoint: cached.MESSAGES ? { type: 'default' } : undefined,
    },
  };
}

/** The part that the last cache point needs in front of it and that the template does not have. */
export function missingCachedPart(
  caching: PromptCaching,
  template: PromptTemplateConfiguration,
): 'tools' | 'system prompt' | null {
  if (caching === 'TOOLS' && !template.chat?.toolConfiguration) return 'tools';
  if (caching === 'SYSTEM' && !template.chat?.system?.length) return 'system prompt';
  return null;
}

/**
 * The template that a save stores, or undefined for a prompt without a message. A text prompt stays
 * one while a single user message is enough for it. A part that is not edited stays as it is.
 */
export function editedTemplate(
  { template, toolConfiguration, caching }: TemplateEdits,
  stored: PromptTemplateConfiguration | undefined,
): PromptTemplateConfiguration | undefined {
  let chat = template ? editedChat(template, stored?.chat) : stored && storedChat(stored);
  if (!chat) return undefined;
  const cached = caching ? cachedPartsOf(caching) : storedCachePoints(stored);
  if (toolConfiguration) {
    chat = {
      ...chat,
      toolConfiguration: editedTools(toolConfiguration, chat.toolConfiguration),
    };
  }
  if (template || caching) chat = withCachedTexts(chat, cached);
  if (toolConfiguration || caching) chat = withCachedTools(chat, cached);
  return (stored?.chat ? undefined : toTextPrompt(chat, cached)) ?? { chat };
}
