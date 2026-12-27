import { describe, expect, it } from 'vitest';

import {
  type ChunkingDraft,
  DEFAULT_CHUNKING,
  formatChunking,
  toChunkingSettings,
  validateChunking,
} from './chunking-form';

function chunking(
  strategy: ChunkingDraft['strategy'],
  numbers: Partial<ChunkingDraft['numbers']> = {},
): ChunkingDraft {
  return { strategy, numbers: { ...DEFAULT_CHUNKING.numbers, ...numbers } };
}

function messages(draft: ChunkingDraft): string[] {
  return Object.values(validateChunking(draft)).filter((message) => message !== undefined);
}

describe('validateChunking', () => {
  it.each(['DEFAULT', 'FIXED_SIZE', 'HIERARCHICAL', 'SEMANTIC', 'NONE'] as const)(
    'should accept the numbers that the form starts with for %s',
    (strategy) => {
      expect(messages(chunking(strategy))).toEqual([]);
    },
  );

  it.each(['', '19', '8193', '20.5', '-20', '1e3'])(
    'should refuse "%s" as the maximum number of tokens',
    (fixedMaxTokens) => {
      expect(messages(chunking('FIXED_SIZE', { fixedMaxTokens }))).toEqual([
        'Enter a whole number from 20 to 8192.',
      ]);
    },
  );

  it('should ask for one or more overlap tokens, without an upper limit', () => {
    expect(messages(chunking('HIERARCHICAL', { overlapTokens: '0' }))).toEqual([
      'Enter a whole number of 1 or more.',
    ]);
  });

  it('should refuse a child chunk that is larger than its parent chunk', () => {
    const draft = chunking('HIERARCHICAL', { maxParentTokens: '200', maxChildTokens: '300' });

    expect(validateChunking(draft).maxChildTokens).toBe(
      "A child chunk can't be larger than its parent chunk.",
    );
  });

  it('should ignore a wrong number of a strategy that is not chosen', () => {
    expect(messages(chunking('SEMANTIC', { fixedMaxTokens: 'x' }))).toEqual([]);
  });
});

describe('toChunkingSettings', () => {
  it('should send nothing for the default chunking', () => {
    expect(toChunkingSettings(DEFAULT_CHUNKING)).toBeUndefined();
  });

  it.each([
    ['FIXED_SIZE', { maxTokens: 300, overlapPercentage: 20 }],
    ['HIERARCHICAL', { maxParentTokens: 1500, maxChildTokens: 300, overlapTokens: 60 }],
    ['SEMANTIC', { maxTokens: 300, bufferSize: 0, breakpointThreshold: 95 }],
    ['NONE', {}],
  ] as const)('should send only the numbers of %s', (strategy, numbers) => {
    expect(toChunkingSettings(chunking(strategy))).toEqual({ strategy, ...numbers });
  });
});

describe('formatChunking', () => {
  it('should name the default when nothing is stored', () => {
    expect(formatChunking(null)).toBe('Default chunking');
  });

  it('should name the strategy with its numbers', () => {
    const settings = { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 20 } as const;

    expect(formatChunking(settings)).toBe('Fixed-size chunking (300 tokens, 20% overlap)');
  });
});
