import type { ToolChoice, ToolConfiguration } from '@aws-sdk/client-bedrock-agent';
import { z } from 'zod';

const MAX_TOOL_NAME_LENGTH = 64;
const TOOL_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/**
 * The parts of a prompt in the order in which a model reads them. A cache point after a part covers
 * the parts before it too, so the setting names the last part that is cached.
 */
const CACHED_UP_TO = ['NONE', 'TOOLS', 'SYSTEM', 'MESSAGES'] as const;

export type PromptCaching = (typeof CACHED_UP_TO)[number];
export type PromptPart = Exclude<PromptCaching, 'NONE'>;

export const promptCachingSchema = z.enum(CACHED_UP_TO);

export const toolConfigurationSchema = z.object({
  tools: z.array(
    z.object({
      name: z.string().max(MAX_TOOL_NAME_LENGTH).regex(TOOL_NAME_PATTERN),
      description: z.string().min(1).nullable(),
      inputSchema: z.json(),
      /** Null when the prompt does not say. */
      strict: z.boolean().nullable(),
    }),
  ),
  toolChoice: z.discriminatedUnion('type', [
    z.object({ type: z.literal('auto') }),
    z.object({ type: z.literal('any') }),
    // Bedrock checks this name only at a run, so a stored one can be any text
    z.object({ type: z.literal('tool'), name: z.string() }),
  ]),
});

/** The tools of a prompt and which of them the model has to use. */
export type ToolConfigurationInput = z.infer<typeof toolConfigurationSchema>;

/** Which parts of a prompt have a cache point. */
export type CachedParts = Readonly<Record<PromptPart, boolean>>;

export function cachedPartsOf(caching: PromptCaching): CachedParts {
  const last = CACHED_UP_TO.indexOf(caching);
  const isCached = (part: PromptPart) => CACHED_UP_TO.indexOf(part) <= last;
  return {
    TOOLS: isCached('TOOLS'),
    SYSTEM: isCached('SYSTEM'),
    MESSAGES: isCached('MESSAGES'),
  };
}

/** The blocks with a cache point after the last one, or without any. */
export function withCachePoint<Block extends object>(
  blocks: readonly Block[],
  isCached: boolean,
): (Block | { cachePoint: { type: 'default' } })[] {
  const content = blocks.filter((block) => !('cachePoint' in block && block.cachePoint));
  return isCached && content.length > 0
    ? [...content, { cachePoint: { type: 'default' } }]
    : content;
}

export function toToolConfigurationDto(
  configuration: ToolConfiguration | undefined,
): ToolConfigurationInput {
  const { tools = [], toolChoice } = configuration ?? {};
  return {
    tools: tools.flatMap(({ toolSpec }) =>
      toolSpec
        ? [
            {
              name: toolSpec.name ?? '',
              description: toolSpec.description ?? null,
              inputSchema: (toolSpec.inputSchema?.json ??
                null) as ToolConfigurationInput['tools'][number]['inputSchema'],
              strict: toolSpec.strict ?? null,
            },
          ]
        : [],
    ),
    toolChoice: toToolChoiceDto(toolChoice),
  };
}

/** Without a choice the model decides, as with "auto". */
function toToolChoiceDto(toolChoice: ToolChoice | undefined): ToolConfigurationInput['toolChoice'] {
  if (toolChoice?.tool) return { type: 'tool', name: toolChoice.tool.name ?? '' };
  return { type: toolChoice?.any ? 'any' : 'auto' };
}

function toToolChoice(choice: ToolConfigurationInput['toolChoice']): ToolChoice {
  switch (choice.type) {
    case 'tool':
      return { tool: { name: choice.name } };
    case 'any':
      return { any: {} };
    case 'auto':
      return { auto: {} };
  }
}

/** Undefined without tools, because Bedrock refuses an empty list. */
export function toToolConfiguration({ tools, toolChoice }: ToolConfigurationInput) {
  if (tools.length === 0) return undefined;
  return {
    tools: tools.map(({ name, description, inputSchema, strict }) => ({
      toolSpec: {
        name,
        description: description ?? undefined,
        inputSchema: { json: inputSchema },
        strict: strict ?? undefined,
      },
    })),
    toolChoice: toToolChoice(toolChoice),
  };
}
