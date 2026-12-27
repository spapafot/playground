import {
  type ChunkingConfiguration,
  type ParsingConfiguration,
  ParsingStrategy,
  type VectorIngestionConfiguration,
} from '@aws-sdk/client-bedrock-agent';
import { z } from 'zod';

const MAX_TOKENS = 8192;
const MIN_CHUNK_TOKENS = 20;
const MAX_OVERLAP_PERCENTAGE = 99;
const MIN_BREAKPOINT_THRESHOLD = 50;
const MAX_BREAKPOINT_THRESHOLD = 99;
const MAX_PARSING_PROMPT_LENGTH = 10_000;
const MAX_MODEL_ARN_LENGTH = 2048;
const MODEL_ARN_PATTERN = /^arn:aws(-[^:]+)?:bedrock:/;

export const bedrockModelArnSchema = z
  .string()
  .max(MAX_MODEL_ARN_LENGTH)
  .regex(MODEL_ARN_PATTERN, 'Expected the ARN of a Bedrock model or inference profile');

const chunkTokens = z.number().int().min(MIN_CHUNK_TOKENS).max(MAX_TOKENS);
const levelTokens = z.number().int().min(1).max(MAX_TOKENS);

export const chunkingSchema = z.discriminatedUnion('strategy', [
  z.object({
    strategy: z.literal('FIXED_SIZE'),
    maxTokens: chunkTokens,
    overlapPercentage: z.number().int().min(1).max(MAX_OVERLAP_PERCENTAGE),
  }),
  z.object({
    strategy: z.literal('HIERARCHICAL'),
    maxParentTokens: levelTokens,
    maxChildTokens: levelTokens,
    overlapTokens: z.number().int().min(1),
  }),
  z.object({
    strategy: z.literal('SEMANTIC'),
    maxTokens: chunkTokens,
    bufferSize: z.number().int().min(0).max(1),
    breakpointThreshold: z
      .number()
      .int()
      .min(MIN_BREAKPOINT_THRESHOLD)
      .max(MAX_BREAKPOINT_THRESHOLD),
  }),
  z.object({ strategy: z.literal('NONE') }),
]);

export const parsingSchema = z.discriminatedUnion('strategy', [
  z.object({ strategy: z.literal('BEDROCK_DATA_AUTOMATION') }),
  z.object({
    strategy: z.literal('BEDROCK_FOUNDATION_MODEL'),
    modelArn: bedrockModelArnSchema,
    prompt: z.string().min(1).max(MAX_PARSING_PROMPT_LENGTH).optional(),
  }),
  // Playground's forms offer neither, but a data source can have them
  z.object({ strategy: z.literal('MULTI_MODAL_EMBEDDINGS') }),
  z.object({ strategy: z.literal('SMART_PARSING') }),
]);

/** A stored parser. It need not pass the rules for a new one. */
export const loadedParsingSchema = z.object({
  strategy: z.enum(ParsingStrategy),
  modelArn: z.string().optional(),
  prompt: z.string().optional(),
});

/** What is left out is Bedrock's default: about 300 tokens a chunk, and the default parser. */
export type ChunkingSettings = z.infer<typeof chunkingSchema>;
export type ParsingSettings = z.infer<typeof parsingSchema>;
export type LoadedParsing = z.infer<typeof loadedParsingSchema>;

function toChunkingConfiguration(settings: ChunkingSettings): ChunkingConfiguration {
  switch (settings.strategy) {
    case 'FIXED_SIZE':
      return {
        chunkingStrategy: 'FIXED_SIZE',
        fixedSizeChunkingConfiguration: {
          maxTokens: settings.maxTokens,
          overlapPercentage: settings.overlapPercentage,
        },
      };
    case 'HIERARCHICAL':
      return {
        chunkingStrategy: 'HIERARCHICAL',
        hierarchicalChunkingConfiguration: {
          levelConfigurations: [
            { maxTokens: settings.maxParentTokens },
            { maxTokens: settings.maxChildTokens },
          ],
          overlapTokens: settings.overlapTokens,
        },
      };
    case 'SEMANTIC':
      return {
        chunkingStrategy: 'SEMANTIC',
        semanticChunkingConfiguration: {
          maxTokens: settings.maxTokens,
          bufferSize: settings.bufferSize,
          breakpointPercentileThreshold: settings.breakpointThreshold,
        },
      };
    case 'NONE':
      return { chunkingStrategy: 'NONE' };
  }
}

export function toParsingConfiguration(settings: ParsingSettings): ParsingConfiguration {
  if (settings.strategy !== 'BEDROCK_FOUNDATION_MODEL') {
    return { parsingStrategy: settings.strategy };
  }
  return {
    parsingStrategy: 'BEDROCK_FOUNDATION_MODEL',
    bedrockFoundationModelConfiguration: {
      modelArn: settings.modelArn,
      parsingPrompt: settings.prompt ? { parsingPromptText: settings.prompt } : undefined,
    },
  };
}

export function toVectorIngestionConfiguration({
  chunking,
  parsing,
}: {
  chunking?: ChunkingSettings;
  parsing?: ParsingSettings;
}): VectorIngestionConfiguration | undefined {
  if (!chunking && !parsing) return undefined;
  return {
    chunkingConfiguration: chunking && toChunkingConfiguration(chunking),
    parsingConfiguration: parsing && toParsingConfiguration(parsing),
  };
}

/** Null for the default strategy, and for one that was stored without its settings. */
export function toChunkingSettings(
  configuration: ChunkingConfiguration | undefined,
): ChunkingSettings | null {
  const fixed = configuration?.fixedSizeChunkingConfiguration;
  const hierarchical = configuration?.hierarchicalChunkingConfiguration;
  const semantic = configuration?.semanticChunkingConfiguration;
  if (configuration?.chunkingStrategy === 'NONE') return { strategy: 'NONE' };
  if (fixed) {
    return {
      strategy: 'FIXED_SIZE',
      maxTokens: fixed.maxTokens ?? 0,
      overlapPercentage: fixed.overlapPercentage ?? 0,
    };
  }
  if (hierarchical) {
    const [parent, child] = hierarchical.levelConfigurations ?? [];
    return {
      strategy: 'HIERARCHICAL',
      maxParentTokens: parent?.maxTokens ?? 0,
      maxChildTokens: child?.maxTokens ?? 0,
      overlapTokens: hierarchical.overlapTokens ?? 0,
    };
  }
  if (semantic) {
    return {
      strategy: 'SEMANTIC',
      maxTokens: semantic.maxTokens ?? 0,
      bufferSize: semantic.bufferSize ?? 0,
      breakpointThreshold: semantic.breakpointPercentileThreshold ?? 0,
    };
  }
  return null;
}

export function toParsingSettings(
  configuration: ParsingConfiguration | undefined,
): ParsingSettings | null {
  const strategy = configuration?.parsingStrategy;
  if (strategy && strategy !== 'BEDROCK_FOUNDATION_MODEL') return { strategy };
  const model = configuration?.bedrockFoundationModelConfiguration;
  if (!model) return null;
  return {
    strategy: 'BEDROCK_FOUNDATION_MODEL',
    modelArn: model.modelArn ?? '',
    prompt: model.parsingPrompt?.parsingPromptText,
  };
}
