import { describe, expect, it } from 'vitest';

import type { RetrievedChunk } from '../knowledge-bases-types';
import {
  citeResponse,
  conversationMessages,
  conversationText,
  type Exchange,
  formatFilter,
  lastSessionId,
  s3ObjectOf,
} from './exchange';

function chunk(text: string): RetrievedChunk {
  return { text, source: `s3://lc-docs/${text}.txt`, score: null, metadata: {} };
}

const CHUNKS_EXCHANGE: Exchange = {
  id: 0,
  question: 'leave?',
  settings: {},
  answer: { kind: 'chunks', chunks: [chunk('one'), chunk('two')] },
};
const RESPONSE_EXCHANGE: Exchange = {
  id: 1,
  question: 'travel?',
  settings: {},
  answer: {
    kind: 'response',
    modelName: 'Nova Pro',
    response: { sessionId: 'session-1', text: 'Take a train.', citations: [] },
  },
};

describe('citeResponse', () => {
  it('should put the footnotes after the part that they belong to', () => {
    const { parts, sources } = citeResponse({
      sessionId: 's',
      text: 'Notice. One. Two. End.',
      citations: [
        { text: 'One.', sources: [chunk('one')] },
        { text: 'Two.', sources: [chunk('two'), chunk('three')] },
      ],
    });

    expect(parts).toEqual([
      { text: 'Notice. One.', footnotes: [1] },
      { text: ' Two.', footnotes: [2, 3] },
      { text: ' End.', footnotes: [] },
    ]);
    expect(sources.map(({ text }) => text)).toEqual(['one', 'two', 'three']);
  });

  it('should find the second of two equal parts after the first', () => {
    const { parts } = citeResponse({
      sessionId: 's',
      text: 'Yes. Yes.',
      citations: [
        { text: 'Yes.', sources: [chunk('one')] },
        { text: 'Yes.', sources: [chunk('two')] },
      ],
    });

    expect(parts.map(({ text }) => text)).toEqual(['Yes.', ' Yes.']);
  });

  it('should keep the whole text when a cited part is not in it', () => {
    const { parts } = citeResponse({
      sessionId: 's',
      text: 'All of it.',
      citations: [{ text: 'Something else.', sources: [chunk('one')] }],
    });

    expect(parts.map(({ text }) => text).join('')).toBe('All of it.');
  });
});

describe('lastSessionId', () => {
  it('should go on with the session of the last response, also after another answer', () => {
    expect(lastSessionId([CHUNKS_EXCHANGE, RESPONSE_EXCHANGE])).toBe('session-1');
    expect(lastSessionId([RESPONSE_EXCHANGE, CHUNKS_EXCHANGE])).toBe('session-1');
    expect(lastSessionId([CHUNKS_EXCHANGE])).toBeUndefined();
    expect(lastSessionId([])).toBeUndefined();
  });
});

describe('conversationText', () => {
  it('should hold every question with its answer', () => {
    expect(conversationText([CHUNKS_EXCHANGE, RESPONSE_EXCHANGE])).toBe(
      [
        'User: leave?',
        '[1] one\ns3://lc-docs/one.txt',
        '[2] two\ns3://lc-docs/two.txt',
        'User: travel?',
        'Nova Pro: Take a train.',
      ].join('\n\n'),
    );
  });
});

describe('s3ObjectOf', () => {
  it('should read the bucket and the key of an object only', () => {
    expect(s3ObjectOf('s3://lc-docs/a/b.txt')).toEqual({ bucketName: 'lc-docs', key: 'a/b.txt' });
    expect(s3ObjectOf('https://example.com/a')).toBeNull();
    expect(s3ObjectOf(null)).toBeNull();
  });
});

describe('formatFilter', () => {
  it('should keep the type of the value visible', () => {
    expect(formatFilter({ filter: { key: 'year', operator: 'equals', value: 2026 } })).toBe(
      'year equals 2026',
    );
    expect(formatFilter({ filter: { key: 'year', operator: 'equals', value: '2026' } })).toBe(
      'year equals "2026"',
    );
  });
});

describe('conversationMessages', () => {
  it('should hold the generated answers with their questions, without the source chunks', () => {
    expect(conversationMessages([CHUNKS_EXCHANGE, RESPONSE_EXCHANGE])).toEqual([
      { role: 'user', text: 'travel?' },
      { role: 'assistant', text: 'Take a train.' },
    ]);
  });

  it('should leave out a question whose answer is empty', () => {
    const response = { sessionId: 'session-1', text: ' ', citations: [] };
    const empty: Exchange = {
      ...RESPONSE_EXCHANGE,
      answer: { kind: 'response', modelName: 'Nova Pro', response },
    };
    expect(conversationMessages([empty])).toEqual([]);
  });
});
