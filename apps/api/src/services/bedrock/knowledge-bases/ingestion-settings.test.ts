import { describe, expect, it } from 'vitest';
import {
  type ChunkingSettings,
  chunkingSchema,
  type ParsingSettings,
  parsingSchema,
  toChunkingSettings,
  toParsingSettings,
  toVectorIngestionConfiguration,
} from './ingestion-settings.js';

const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0';

const CHUNKING: ChunkingSettings[] = [
  { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 20 },
  { strategy: 'HIERARCHICAL', maxParentTokens: 1500, maxChildTokens: 300, overlapTokens: 60 },
  { strategy: 'SEMANTIC', maxTokens: 300, bufferSize: 0, breakpointThreshold: 95 },
  { strategy: 'NONE' },
];
const PARSING: ParsingSettings[] = [
  { strategy: 'BEDROCK_DATA_AUTOMATION' },
  { strategy: 'BEDROCK_FOUNDATION_MODEL', modelArn: MODEL_ARN, prompt: 'Read the tables.' },
];

describe('ingestion settings', () => {
  it.each(CHUNKING)('should read back the $strategy chunking that it sends', (chunking) => {
    const sent = toVectorIngestionConfiguration({ chunking });

    expect(chunkingSchema.parse(chunking)).toEqual(chunking);
    expect(sent?.chunkingConfiguration?.chunkingStrategy).toBe(chunking.strategy);
    expect(toChunkingSettings(sent?.chunkingConfiguration)).toEqual(chunking);
  });

  it.each(PARSING)('should read back the $strategy parser that it sends', (parsing) => {
    const sent = toVectorIngestionConfiguration({ parsing });

    expect(parsingSchema.parse(parsing)).toEqual(parsing);
    expect(sent?.parsingConfiguration?.parsingStrategy).toBe(parsing.strategy);
    expect(toParsingSettings(sent?.parsingConfiguration)).toEqual(parsing);
  });

  it('should send nothing for the defaults and read them as null', () => {
    expect(toVectorIngestionConfiguration({})).toBeUndefined();
    expect(toChunkingSettings(undefined)).toBeNull();
    expect(toParsingSettings(undefined)).toBeNull();
  });

  it.each([
    { strategy: 'FIXED_SIZE', maxTokens: 19, overlapPercentage: 20 },
    { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 100 },
    { strategy: 'HIERARCHICAL', maxParentTokens: 8193, maxChildTokens: 300, overlapTokens: 60 },
    { strategy: 'SEMANTIC', maxTokens: 300, bufferSize: 2, breakpointThreshold: 95 },
    { strategy: 'SEMANTIC', maxTokens: 300, bufferSize: 0, breakpointThreshold: 49 },
  ])('should refuse settings outside the limits of Bedrock: %j', (chunking) => {
    expect(chunkingSchema.safeParse(chunking).success).toBe(false);
  });
});
